"""Checkout transaction proofs inside the disposable test-holds-postgres container."""
from concurrent.futures import ThreadPoolExecutor
import json
import re
import selectors
import subprocess
import sys
import time


if len(sys.argv) != 3 or not re.fullmatch(r"sb-holds-test-[0-9a-f]{10}", sys.argv[1]):
    raise SystemExit("Run via python3 scripts/test-holds-postgres.py")
container, database = sys.argv[1:]
psql = ["docker", "exec", "-i", container, "psql", "-X", "-qAt", "-U", "postgres",
        "-d", database, "-v", "ON_ERROR_STOP=1"]
s1, s2 = "a" * 64, "b" * 64
url = "https://checkout.stripe.com/c/pay/cs_test_Fixture#somehash"


def literal(value):
    if value is None:
        return "null"
    if isinstance(value, int):
        return str(value)
    return "'" + value.replace("'", "''") + "'"


def query(statement):
    try:
        return subprocess.run(psql, input=statement, text=True, check=True, capture_output=True,
                              timeout=10).stdout.strip()
    except subprocess.CalledProcessError as error:
        raise RuntimeError(error.stderr) from error


def rpc(name, *parameters):
    return f"select public.sb_{name}({', '.join(map(literal, parameters))});"


def call(name, *parameters):
    return json.loads(query("set role service_role;\n" + rpc(name, *parameters)))


def success(result, status):
    assert result["ok"] and result["order"]["status"] == status, result
    return result["order"]


def error(result, code):
    assert result == {"ok": False, "code": code}, result


def choices(seats):
    return json.dumps([{"seatId": seat, "ticketTypeId": ticket_type} for seat, ticket_type in seats])


def hold(event, owner=s1, seats=(("a", "standard"), ("b", "standard")), key="hold-key"):
    quoted = json.loads(
        query(f"set role service_role; select public.sb_quote_v2({literal(event)}, {literal(owner)}, "
              f"{literal(choices(seats))}, 1, false);")
    )
    assert quoted["ok"], quoted
    result = call("create_hold_v2", event, owner, quoted["quote"]["quoteToken"], key)
    assert result["ok"] and result["hold"]["status"] == "active", result
    return result["hold"]


def begin(event, source, owner=s1, key="checkout-key"):
    return success(call("checkout_begin", event, owner, source["id"], key), "creating_checkout")


def attach(order, reference, owner=s1, status="pending_payment"):
    return success(call("checkout_attach", order["id"], owner, reference, url, order["requestedExpiresAt"]), status)


def applied(order, event, reference, *, kind="paid", amount=None, currency="PLN"):
    if kind == "failed":
        return call("checkout_apply", event, reference, order["id"], kind, None, None)
    return call("checkout_apply", event, reference, order["id"], kind,
                order["subtotalMinor"] if amount is None else amount, currency)


def expire_reservation(event, order):
    query(f"""
      begin;
      update sb_hold.checkout_orders set expires_at=clock_timestamp()-interval '1 second'
        where id={literal(order['id'])};
      update sb_hold.seats as s set expires_at=o.expires_at from sb_hold.checkout_orders as o
        where s.event_id={literal(event)} and s.active_order=o.id and o.id={literal(order['id'])};
      commit;
    """)


def wait_for_block():
    deadline = time.monotonic() + 4
    while time.monotonic() < deadline:
        if query("""
          select coalesce((select cardinality(pg_blocking_pids(pid)) > 0
            from pg_stat_activity where application_name = 'sb-checkout-follower'), false);
        """) == "t":
            return
        time.sleep(0.03)
    raise AssertionError("The second transaction did not wait on a PostgreSQL lock")


def race(first_sql, second_sql, *, first_role="service_role", delay=0, while_blocked=None):
    """Keep the first real transaction open until PostgreSQL shows the follower waiting."""
    with subprocess.Popen(psql, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True) as first:
        first.stdin.write(f"begin; set local role {first_role}; {first_sql}\n")
        first.stdin.flush()
        with selectors.DefaultSelector() as ready:
            ready.register(first.stdout, selectors.EVENT_READ)
            assert ready.select(5), "First transaction did not reach its lock barrier"
            first_result = json.loads(first.stdout.readline())
            with ThreadPoolExecutor(max_workers=1) as pool:
                second = pool.submit(query, "set application_name='sb-checkout-follower';"
                                            "set role service_role;" + second_sql)
                try:
                    wait_for_block()
                    time.sleep(delay)
                    if while_blocked:
                        first.stdin.write("set local role service_role; " + while_blocked + "\n")
                        first.stdin.flush()
                        assert ready.select(5), "First transaction could not finish its follow-up"
                        row = first.stdout.readline()
                        assert row, first.stderr.read()
                        first_result = json.loads(row)
                finally:
                    if first.poll() is None:
                        first.stdin.write("commit;\n\\q\n")
                        first.stdin.flush()
                second_result = json.loads(second.result())
        assert first.wait(timeout=5) == 0, first.stderr.read()
    return first_result, second_result


query("""
  insert into sb_hold.events(id,status,companion_policy)
    select case_name, 'open', case when case_name='checkout-flow' then 'requires_pair' else 'optional' end
    from unnest(array[
      'checkout-flow','checkout-groups','checkout-deferred','checkout-mismatch','checkout-reclaim',
      'checkout-cancel','checkout-pay','checkout-decision','checkout-unknown','checkout-invalid',
      'checkout-later','checkout-fence','checkout-fence-attached','checkout-fence-deferred',
      'checkout-fence-paid','checkout-hold-deadline'
    ]) as cases(case_name);
  insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor,kind,pair_id,paired_seat_id)
    select id, seat, 'section', 1, pos, 'row', pos, 5500 + pos * 1001,
      case when id='checkout-flow' and seat='a' then 'wheelchair_bay'
        when id='checkout-flow' and seat='b' then 'companion_seat' else 'seat' end,
      case when id='checkout-flow' and seat in ('a','b') then 'accessible-pair' end,
      case when id='checkout-flow' and seat='a' then 'b' when id='checkout-flow' and seat='b' then 'a' end
    from sb_hold.events cross join (values ('a',1),('b',2),('c',3)) as seats(seat,pos)
    where id like 'checkout-%';
  insert into sb_hold.ticket_types(event_id,id,label,sort_order,adjustment_minor)
    select id, kind, kind, sort_order, adjustment from sb_hold.events
    cross join (values ('standard',0,0),('reduced',1,-503)) as types(kind,sort_order,adjustment)
    where id like 'checkout-%';
""")

assert query("""
  select (select count(*)=7 and bool_and(p.prosecdef
      and 'search_path=pg_catalog'=any(p.proconfig)
      and not has_function_privilege('anon',p.oid,'execute')
      and not has_function_privilege('authenticated',p.oid,'execute')
      and has_function_privilege('service_role',p.oid,'execute'))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'sb_checkout_%')
  and (select count(*)=2 and bool_and(c.relrowsecurity
      and not has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger')
      and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete,truncate,references,trigger')
      and not has_table_privilege('service_role',c.oid,'select,insert,update,delete,truncate,references,trigger'))
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='sb_hold' and c.relname in ('checkout_orders','checkout_webhook_inbox'))
  and not exists (select 1 from pg_policies where schemaname='sb_hold'
    and tablename in ('checkout_orders','checkout_webhook_inbox'))
  and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname like 'checkout_%');
""") == "t"
for role in ("anon", "authenticated"):
    try:
        query(f"set role {role};" + rpc("checkout_current", "checkout-flow", s1))
    except RuntimeError as error_detail:
        assert "permission denied for function sb_checkout_current" in str(error_detail), error_detail
    else:
        raise AssertionError(f"{role} could execute checkout RPC")
print("Checkout grants: seven service-only RPCs, private deny-all RLS, anon/auth denied")

event = "checkout-flow"
source = hold(event, seats=(("a", "reduced"), ("b", "standard")))
assert source["subtotalMinor"] == 13500
assert source["items"] == [
    {"seatId": "a", "ticketTypeId": "reduced", "priceMinor": 5998, "kind": "wheelchair_bay",
     "pairId": "accessible-pair", "pairedSeatId": "b"},
    {"seatId": "b", "ticketTypeId": "standard", "priceMinor": 7502, "kind": "companion_seat",
     "pairId": "accessible-pair", "pairedSeatId": "a"},
]
error(call("checkout_begin", event, s2, source["id"], "checkout-key"), "not_found")
error(call("checkout_begin", "checkout-invalid", s1, source["id"], "checkout-key"), "not_found")
request = rpc("checkout_begin", event, s1, source["id"], "checkout-key")
first, replay = race(request, request)
order = success(first, "creating_checkout")
assert first == replay
assert order["items"] == source["items"] and order["holdExpiresAt"] == source["expiresAt"]
assert order["subtotalMinor"] == source["subtotalMinor"] and order["version"] == source["version"]
assert order["checkoutUrl"] is None and order["expiresAt"] is None and "sessionHash" not in order
error(call("checkout_begin", event, s1, source["id"], "different-key"), "idempotency_key_reused")
error(call("checkout_get", order["id"], s2), "not_found")
assert call("checkout_current", event, s2) == {"ok": True, "order": None}
assert query(f"""
  select requested_expires_at = floor(extract(epoch from first_attempt_at))::bigint + 1860
    and extract(epoch from hold_expires_at - first_attempt_at) between 590 and 600
    and (select hold_seconds=600 from sb_hold.events where id={literal(event)})
    from sb_hold.checkout_orders where id={literal(order['id'])};
""") == "t"
error(call("checkout_attach", order["id"], s1, "cs_test_Flow", "https://evil.example/x",
           order["requestedExpiresAt"]), "invalid_request")
error(call("checkout_attach", order["id"], s1, "cs_test_Flow", url,
           order["requestedExpiresAt"] + 1), "invalid_provider_expiry")
pending = attach(order, "cs_test_Flow")
assert pending["checkoutUrl"] == url
assert call("checkout_current", event, s1)["order"] == pending
assert call("checkout_fail", order["id"], s1, "failed", "stale_create_failure")["order"] == pending
released = call("release_hold", source["id"], s1)["hold"]
assert released == {**source, "status": "released"}
assert call("current_hold", event, s1) == {"ok": False, "code": "not_found"}
assert all(seat["status"] == "held" for seat in call("inventory", event, "section")["seats"][:2])
assert call("create_hold", event, s2, "{a,b}", 1, "cannot-claim")["code"] == "held"
assert query(f"""
  select count(*)=2 and bool_and(active_hold is null and expires_at=to_timestamp({order['requestedExpiresAt']}))
    from sb_hold.seats where event_id={literal(event)} and active_order={literal(order['id'])};
""") == "t"
pay_sql = rpc("checkout_apply", "evt_Flowpaid", "cs_test_Flow", order["id"], "paid", order["subtotalMinor"], "PLN")
first_payment, replay_payment = race(pay_sql, pay_sql)
paid = success(first_payment, "paid")
assert first_payment["disposition"] == "applied"
assert success(replay_payment, "paid") == paid and replay_payment["disposition"] == "duplicate"
failed_payment = applied(order, "evt_Flowfail", "cs_test_Flow", kind="failed")
assert success(failed_payment, "paid") == paid and failed_payment["disposition"] == "ignored"
assert attach(order, "cs_test_Flow", status="paid") == paid
assert paid["checkoutUrl"] is None
assert all(seat["status"] == "sold" for seat in call("inventory", event, "section")["seats"][:2])
assert call("create_hold", event, s2, "{a,b}", 1, "cannot-claim-sold")["code"] == "unavailable"
assert call("quote_v2", event, s2, choices((("a", "standard"), ("b", "standard"))), 1, "false")["code"] == "unavailable"
print("Checkout exact replay, owned status, original hold expiry/pair snapshot, inventory, and one paid transition")

event = "checkout-groups"
source_a = hold(event)
order_a = begin(event, source_a)
# A replacement seat claim creates a partially invalid source group. The
# second owner validly holds b/c while the old order still expects a/b.
query(f"update sb_hold.seats set active_hold=null, expires_at=null where event_id={literal(event)} and seat_id='b';")
source_b = hold(event, s2, (("b", "standard"), ("c", "standard")))
order_b = begin(event, source_b, s2)
valid, rejected = race(
    rpc("checkout_attach", order_b["id"], s2, "cs_test_GroupB", url, order_b["requestedExpiresAt"]),
    rpc("checkout_attach", order_a["id"], s1, "cs_test_GroupA", url, order_a["requestedExpiresAt"]),
)
success(valid, "pending_payment")
error(rejected, "reservation_conflict")
assert query(f"""
  select count(*)=3 and bool_and(case when seat_id='a' then active_hold={literal(source_a['id'])}
      and active_order is null else active_hold is null and active_order={literal(order_b['id'])} end)
    from sb_hold.seats where event_id={literal(event)};
""") == "t"
assert success(call("checkout_get", order_a["id"], s1), "creating_checkout")["checkoutUrl"] is None
print("Overlapping checkout attach attempts waited on the shared seat; rejected group transferred zero seats")

event = "checkout-deferred"
order = begin(event, hold(event))
error(applied({"id": "00000000-0000-4000-8000-000000000001", "subtotalMinor": 12},
              "evt_Orphan", "cs_test_Orphan"), "not_found")
foreign_before = applied(order, "evt_ForeignBefore", "cs_test_Unknown")
paid_before = applied(order, "evt_PaidBefore", "cs_test_Deferred")
duplicate_before = applied(order, "evt_PaidBefore", "cs_test_Deferred")
for result, disposition in ((foreign_before, "deferred"), (paid_before, "deferred"), (duplicate_before, "duplicate")):
    success(result, "creating_checkout")
    assert result["disposition"] == disposition
error(applied(order, "evt_PaidBefore", "cs_test_Deferred", amount=1), "event_id_reused")
assert query(f"""
  select count(*)=2 and bool_and(disposition='deferred') from sb_hold.checkout_webhook_inbox
    where order_id={literal(order['id'])};
""") == "t"
paid = attach(order, "cs_test_Deferred", status="paid")
assert paid["checkoutUrl"] is None
error(applied(order, "evt_ForeignAfter", "cs_test_Unknown"), "provider_mismatch")
assert query(f"""
  select count(*)=2 and count(*) filter (where disposition='applied')=1
    and count(*) filter (where disposition='foreign')=1
    from sb_hold.checkout_webhook_inbox where order_id={literal(order['id'])};
""") == "t"
print("Webhook before attach deferred once; same-reference paid applied atomically; foreign event ignored")

event = "checkout-mismatch"
order = begin(event, hold(event))
attach(order, "cs_test_Mismatch")
success(applied(order, "evt_BadAmount", "cs_test_Mismatch", amount=order["subtotalMinor"] + 1), "review_required")
another = begin(event, hold(event, s2), s2)
error(call("checkout_attach", another["id"], s2, "cs_test_Mismatch", url, another["requestedExpiresAt"]),
      "provider_mismatch")
attach(another, "cs_test_Currency", s2)
success(applied(another, "evt_BadCurrency", "cs_test_Currency", currency="EUR"), "review_required")
assert query(f"""
  select bool_and(state='available' and active_order is null) from sb_hold.seats where event_id={literal(event)};
""") == "t"
success(applied(another, "evt_CorrectTooLate", "cs_test_Currency"), "review_required")
print("Mismatched amount/currency and reused provider reference never sold seats or revived a released order")

event = "checkout-reclaim"
source = hold(event)
order = begin(event, source)
attach(order, "cs_test_Reclaim")
expire_reservation(event, order)
v1 = call("create_hold", event, s2, "{a}", 1, "v1-reclaim-key")
assert v1["ok"], v1
v2 = hold(event, s1, (("b", "standard"),), key="v2-reclaim-key")
error(call("checkout_begin", event, s1, v2["id"], "checkout-key"), "idempotency_key_reused")
success(call("checkout_get", order["id"], s1), "expired")
success(applied(order, "evt_LateReclaim", "cs_test_Reclaim"), "review_required")
call("release_hold", source["id"], s1)
assert query(f"""
  select count(*)=2 and bool_and(state='available' and active_order is null
      and active_hold=case seat_id when 'a' then {literal(v1['hold']['id'])}::uuid else {literal(v2['id'])}::uuid end)
    from sb_hold.seats where event_id={literal(event)} and seat_id in ('a','b');
""") == "t"
print("Expired order seats were reclaimed through v1 and v2; expiry, late payment and stale hold release preserved replacements")

event = "checkout-later"
prior = begin(event, hold(event, seats=(("b", "standard"),)))
attach(prior, "cs_test_Prior")
next_hold = hold(event, seats=(("a", "standard"),), key="next-hold")
next_request = rpc("checkout_begin", event, s1, next_hold["id"], "next-attempt")
error(call("checkout_begin", event, s1, next_hold["id"], "next-attempt"), "active_order_exists")
expire_reservation(event, prior)
# Legacy create locks a then b. The new checkout waits on a and must leave
# the older order's b unlocked so the legacy transaction can finish.
legacy_conflict, next_created = race(
    f"select to_jsonb(seat_id) from sb_hold.seats where event_id={literal(event)} and seat_id='a' for update;",
    next_request,
    first_role="postgres",
    while_blocked=rpc("create_hold", event, s2, "{a,b}", 1, "sorted-competitor"),
)
assert legacy_conflict == {"ok": False, "code": "held", "seatIds": ["a"]}
newest = success(next_created, "creating_checkout")
assert query(f"select status from sb_hold.checkout_orders where id={literal(prior['id'])};") == "pending_payment"
closed = success(call("checkout_fail", newest["id"], s1, "failed", "stripe_create_rejected"), "failed")
assert call("checkout_current", event, s1)["order"] == closed
success(call("checkout_get", prior["id"], s1), "expired")
assert call("get_hold", next_hold["id"], s1)["hold"] == next_hold
print("Starting after an elapsed reservation left its seats unlocked and current selects the newest attempt")

for event, first_kind in (("checkout-fence", "fence"), ("checkout-fence-attached", "attach")):
    source = hold(event)
    order = begin(event, source)
    reference = "cs_test_Fence" if first_kind == "fence" else "cs_test_FenceAttached"
    fence_sql = rpc("checkout_fail", order["id"], s1, "review_required", "checkout_compensation_pending")
    attach_sql = rpc("checkout_attach", order["id"], s1, reference, url, order["requestedExpiresAt"])
    if first_kind == "fence":
        assert call("checkout_fail", order["id"], s1, "failed", "checkout_attach_rejected")["order"] == order
        fenced, attempted_attach = race(fence_sql, attach_sql)
        review = success(fenced, "review_required")
        assert review["providerReference"] is None and review["checkoutUrl"] is None
        error(attempted_attach, "checkout_closed")
        # A fresh transaction recovering after a lost fence response must
        # observe review until the service confirms provider expiration.
        assert call("checkout_get", order["id"], s1)["order"] == review
        assert call("checkout_current", event, s1)["order"] == review
        finalized = call("checkout_fail", order["id"], s1, "failed", "checkout_attach_rejected")
        success(finalized, "failed")
        assert call("checkout_fail", order["id"], s1, "failed", "checkout_attach_rejected") == finalized
        assert call("checkout_fail", order["id"], s1, "review_required", "checkout_compensation_pending") == finalized
        assert call("get_hold", source["id"], s1)["hold"] == source
    else:
        attached, attempted_fence = race(attach_sql, fence_sql)
        assert success(attached, "pending_payment")["providerReference"] == reference
        assert attempted_fence == attached
for event, paid_before_fence in (("checkout-fence-deferred", True), ("checkout-fence-paid", False)):
    source = hold(event)
    order = begin(event, source)
    reference = "cs_test_FenceDeferred" if paid_before_fence else "cs_test_FencePaid"
    if paid_before_fence:
        paid = applied(order, "evt_PaidBeforeFence", reference)
        success(paid, "creating_checkout")
        assert paid["disposition"] == "deferred"
    fenced = call("checkout_fail", order["id"], s1, "review_required", "checkout_compensation_pending")
    review = success(fenced, "review_required")
    if not paid_before_fence:
        paid = applied(order, "evt_PaidDuringFence", reference)
        assert success(paid, "review_required") == review
        assert paid["disposition"] == "ignored"
    assert call("checkout_fail", order["id"], s1, "failed", "checkout_attach_rejected") == fenced
    error(call("checkout_attach", order["id"], s1, reference, url, order["requestedExpiresAt"]), "checkout_closed")
    assert call("get_hold", source["id"], s1)["hold"] == source
print("Compensation review fenced attach, survived lost-response recovery, and failed only without paid evidence")

event = "checkout-hold-deadline"
query(f"update sb_hold.events set hold_seconds=2 where id={literal(event)};")
source = hold(event)
order = begin(event, source)
query("select pg_sleep(2.1);")
replacement = hold(event, s2)
error(call("checkout_attach", order["id"], s1, "cs_test_LateAttach", url, order["requestedExpiresAt"]), "hold_inactive")
assert call("get_hold", replacement["id"], s2)["hold"] == replacement
unattached = success(call("checkout_get", order["id"], s1), "creating_checkout")
assert unattached["holdExpiresAt"] == source["expiresAt"] and unattached["checkoutUrl"] is None
print("A provider response after source hold expiry never attached or touched the replacement hold")

for event, first_kind in (("checkout-cancel", "cancel"), ("checkout-pay", "pay")):
    order = begin(event, hold(event))
    reference = "cs_test_Cancel" if first_kind == "cancel" else "cs_test_Pay"
    attach(order, reference)
    error(call("checkout_close", order["id"], s1, "cs_test_Foreign", "cancelled"), "provider_mismatch")
    close_sql = rpc("checkout_close", order["id"], s1, reference, "cancelled")
    pay_sql = rpc("checkout_apply", "evt_" + first_kind, reference, order["id"], "paid", order["subtotalMinor"], "PLN")
    if first_kind == "cancel":
        cancelled, paid = race(close_sql, pay_sql)
        success(cancelled, "cancelled")
        success(paid, "review_required")
        expected = "available"
    else:
        paid, cancelled = race(pay_sql, close_sql)
        assert paid["disposition"] == "applied"
        assert success(cancelled, "paid") == success(paid, "paid")
        expected = "sold"
    assert query(f"""
      select count(*)=2 and bool_and(state={literal(expected)}
          and active_hold is null and active_order is null and expires_at is null)
        from sb_hold.seats where event_id={literal(event)} and seat_id in ('a','b');
    """) == "t"
print("Real pay/cancel lock races resolved safely in both orders")

event = "checkout-decision"
order = begin(event, hold(event))
attach(order, "cs_test_Decision")
query(f"""
  begin;
  update sb_hold.checkout_orders set expires_at=clock_timestamp() + interval '4 seconds' where id={literal(order['id'])};
  update sb_hold.seats as s set expires_at=o.expires_at from sb_hold.checkout_orders as o where s.active_order=o.id
    and o.id={literal(order['id'])};
  commit;
""")
_, paid = race(
    f"select to_jsonb(seat_id) from sb_hold.seats where event_id={literal(event)} and seat_id='a' for update;",
    rpc("checkout_apply", "evt_Decision", "cs_test_Decision", order["id"], "paid", order["subtotalMinor"], "PLN"),
    first_role="postgres", delay=4.2,
)
success(paid, "review_required")
assert query(f"""
  select count(*)=2 and bool_and(state='available' and active_order is null)
    from sb_hold.seats where event_id={literal(event)} and seat_id in ('a','b');
""") == "t"
print("Payment waited across the reservation deadline; database decision clock prevented sale")

event = "checkout-unknown"
source = hold(event)
order = begin(event, source)
success(call("checkout_fail", order["id"], s1, "checkout_unknown", "provider_timeout"), "checkout_unknown")
same = success(call("checkout_begin", event, s1, source["id"], "checkout-key"), "checkout_unknown")
assert same["id"] == order["id"] and same["firstAttemptAt"] == order["firstAttemptAt"]
assert same["requestedExpiresAt"] == order["requestedExpiresAt"] and same["checkoutUrl"] is None
query(f"update sb_hold.checkout_orders set requested_expires_at=floor(extract(epoch from clock_timestamp()))::bigint-1 "
      f"where id={literal(order['id'])};")
timed_out = call("checkout_current", event, s1)
success(timed_out, "review_required")
assert call("checkout_fail", order["id"], s1, "failed", "checkout_attach_rejected") == timed_out
assert call("get_hold", source["id"], s1)["hold"] == source
error(call("checkout_attach", order["id"], s1, "cs_test_Unknown", url, order["requestedExpiresAt"]), "checkout_closed")
print("Unknown attempt kept its original payload and aged into review; source hold remained independent")

event = "checkout-invalid"
legacy = call("create_hold", event, s1, "{a}", 1, "legacy-hold-key")
assert legacy["ok"], legacy
error(call("checkout_begin", event, s1, legacy["hold"]["id"], "checkout-key"), "invalid_hold_snapshot")
call("release_hold", legacy["hold"]["id"], s1)
source = hold(event)
query(f"update sb_hold.events set version=version+1 where id={literal(event)};")
error(call("checkout_begin", event, s1, source["id"], "checkout-key"), "catalog_changed")
assert query(f"select count(*) from sb_hold.checkout_orders where event_id={literal(event)};") == "0"

assert query("select deadlocks from pg_stat_database where datname=current_database();") == "0"
print("Legacy/stale source hold rejected before order creation; no deadlocks observed")
