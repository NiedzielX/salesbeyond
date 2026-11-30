"""Competing cart edits over separate connections to the owned PostgreSQL fixture."""
import concurrent.futures
import json
import subprocess
import sys
import time

from postgres_test_transport import psql_command

psql = psql_command(*sys.argv[1:])


def query(statement):
    return subprocess.run(psql, text=True, input=statement, check=True,
                          capture_output=True, timeout=15).stdout.strip()


def wait_for(application, expected):
    until = time.monotonic() + 2.5
    while time.monotonic() < until:
        actual = query(f"""select wait_event_type || '/' || wait_event
            from pg_stat_activity where application_name = '{application}';""")
        if actual == expected:
            return
        time.sleep(0.03)
    raise AssertionError(f"{application} waiting on {actual}, expected {expected}")


def cart(event, owner, seats, key, expected=None):
    target = json.dumps([{"seatId": seat, "ticketTypeId": "standard"} for seat in seats])
    hold = f"'{expected}'::uuid" if expected is not None else "null"
    return f"public.sb_sync_cart('{event}',repeat('{owner}',64),'{target}',1,{hold},'{key}',false)"


def operation(call, application="cart-race-setup", pause=False):
    return f"""
      set application_name = '{application}';
      set role service_role;
      begin;
      select {call};
      {'select pg_sleep(3);' if pause else ''}
      commit;
    """


def race(first, second, wait_event="Lock/advisory"):
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        a = pool.submit(query, operation(first, "cart-race-first", pause=True))
        wait_for("cart-race-first", "Timeout/PgSleep")
        b = pool.submit(query, operation(second, "cart-race-second"))
        wait_for("cart-race-second", wait_event)
        return json.loads(a.result().splitlines()[0]), json.loads(b.result())


def initial_hold(event, owner="a", seats=("a",)):
    result = json.loads(query(operation(cart(event, owner, seats, "initial-add"))))
    assert result["ok"], result
    return result["hold"]


def claims(event):
    return json.loads(query(f"""
      select coalesce(jsonb_object_agg(seat_id, coalesce(active_hold, active_order)), '{{}}')
      from sb_hold.seats where event_id='{event}' and coalesce(active_hold,active_order) is not null;
    """))


query("""
  insert into sb_hold.events(id,status) values
    ('cart-race-session','open'),('cart-race-union','open'),
    ('cart-race-cart-release','open'),('cart-race-release-cart','open'),
    ('cart-race-cart-checkout','open'),('cart-race-checkout-cart','open'),
    ('cart-race-cart-create','open'),('cart-race-create-cart','open');
  insert into sb_hold.ticket_types(event_id,id,label,adjustment_minor,sort_order)
    select id,'standard','Standard',0,0 from sb_hold.events where id like 'cart-race-%';
  insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor)
    select id,seat,'test',1,pos,'row',pos,6500
    from sb_hold.events cross join (values ('a',1),('b',2),('c',3)) as n(seat,pos)
    where id like 'cart-race-%';
""")

event = "cart-race-session"
old = initial_hold(event)
first, second = race(
    cart(event, "a", ["a", "b"], "first-edit", old["id"]),
    cart(event, "a", ["c"], "second-edit", old["id"]),
)
assert first["ok"] and first["hold"]["expiresAt"] == old["expiresAt"], first
new_hold = first["hold"]["id"]
assert second == {"ok": False, "code": "cart_conflict", "holdId": new_hold}, second
assert claims(event) == {"a": new_hold, "b": new_hold}
print("Cart same-session race: second edit waits, stale expectation rejected, first edit preserved.")

event = "cart-race-union"
a = initial_hold(event)["id"]
b = initial_hold(event, "b", ["b"])["id"]
first, second = race(
    cart(event, "a", ["b"], "first-swap", a),
    cart(event, "b", ["a"], "second-swap", b),
    "Lock/transactionid",
)
assert first == {"ok": False, "code": "held", "seatIds": ["b"]}, first
assert second == {"ok": False, "code": "held", "seatIds": ["a"]}, second
assert claims(event) == {"a": a, "b": b}
print("Cart overlapping union race: canonical locks serialize both swaps and preserve both carts.")

for cart_first in (True, False):
    event = "cart-race-cart-release" if cart_first else "cart-race-release-cart"
    old = initial_hold(event, seats=("a", "b"))["id"]
    edit = cart(event, "a", ["b", "c"], "replace-cart", old)
    release = f"public.sb_release_hold('{old}',repeat('a',64))"
    if cart_first:
        edited, released = race(edit, release)
        assert edited["ok"], edited
        new_hold = edited["hold"]["id"]
        assert claims(event) == {"b": new_hold, "c": new_hold}
    else:
        released, edited = race(release, edit)
        assert edited == {"ok": False, "code": "cart_conflict"}, edited
        assert claims(event) == {}
    assert released["ok"] and released["hold"]["status"] == "released", released
    assert released["hold"]["id"] == old
print("Cart/release races: stale release preserves replacements; a released hold fences a waiting edit.")

for cart_first in (True, False):
    event = "cart-race-cart-checkout" if cart_first else "cart-race-checkout-cart"
    old = initial_hold(event, seats=("a", "b"))["id"]
    edit = cart(event, "a", ["b", "c"], "replace-cart", old)
    checkout = f"public.sb_checkout_begin('{event}',repeat('a',64),'{old}','checkout-race')"
    if cart_first:
        edited, started = race(edit, checkout)
        assert edited["ok"], edited
        assert started == {"ok": False, "code": "hold_inactive"}, started
        new_hold = edited["hold"]["id"]
        assert claims(event) == {"b": new_hold, "c": new_hold}
        assert query(f"select count(*) from sb_hold.checkout_orders where event_id='{event}';") == "0"
    else:
        started, edited = race(checkout, edit)
        assert started["ok"] and started["order"]["status"] == "creating_checkout", started
        assert started["order"]["holdId"] == old
        assert edited == {"ok": False, "code": "active_order_exists"}, edited
        assert claims(event) == {"a": old, "b": old}
        assert query(f"select count(*) from sb_hold.checkout_orders where event_id='{event}';") == "1"
print("Cart/checkout-begin races: a replaced hold cannot start checkout; checkout fences a waiting edit.")

for cart_first in (True, False):
    event = "cart-race-cart-create" if cart_first else "cart-race-create-cart"
    edit = cart(event, "a", ["a", "b"], "first-cart")
    legacy = f"public.sb_create_hold('{event}',repeat('a',64),array['c'],1,'legacy-race')"
    first, second = race(edit, legacy) if cart_first else race(legacy, edit)
    assert first["ok"], first
    winner = first["hold"]["id"]
    code = "active_hold_exists" if cart_first else "cart_conflict"
    assert second == {"ok": False, "code": code, "holdId": winner}, second
    assert claims(event) == ({"a": winner, "b": winner} if cart_first else {"c": winner})
    assert query(f"select count(*) from sb_hold.holds where event_id='{event}';") == "1"
print("Cart/legacy-create races: one hold wins and its claims survive in either ordering.")
