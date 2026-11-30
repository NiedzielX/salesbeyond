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


def mutation(event, owner, seats, key, expected=None, pause=False):
    target = json.dumps([{"seatId": seat, "ticketTypeId": "standard"} for seat in seats])
    hold = f"'{expected}'::uuid" if expected is not None else "null"
    return f"""
      set application_name = 'cart-race-{key}';
      set role service_role;
      begin;
      select public.sb_sync_cart('{event}',repeat('{owner}',64),'{target}',1,{hold},'{key}',false);
      {'select pg_sleep(3);' if pause else ''}
      commit;
    """


def race(first, second, first_key, second_key, wait_event):
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        a = pool.submit(query, first)
        wait_for(f"cart-race-{first_key}", "Timeout/PgSleep")
        b = pool.submit(query, second)
        wait_for(f"cart-race-{second_key}", wait_event)
        return json.loads(a.result().splitlines()[0]), json.loads(b.result())


query("""
  insert into sb_hold.events(id,status) values ('cart-race-session','open'),('cart-race-union','open');
  insert into sb_hold.ticket_types(event_id,id,label,adjustment_minor,sort_order)
    select id,'standard','Standard',0,0 from sb_hold.events where id like 'cart-race-%';
  insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor)
    select id,seat,'test',1,pos,'row',pos,6500
    from sb_hold.events cross join (values ('a',1),('b',2),('c',3)) as n(seat,pos)
    where id like 'cart-race-%';
""")

event = "cart-race-session"
old = json.loads(query(mutation(event, "a", ["a"], "initial-add")))["hold"]
first, second = race(
    mutation(event, "a", ["a", "b"], "first-edit", old["id"], True),
    mutation(event, "a", ["c"], "second-edit", old["id"]),
    "first-edit", "second-edit", "Lock/advisory",
)
assert first["ok"] and first["hold"]["expiresAt"] == old["expiresAt"], first
assert second == {"ok": False, "code": "cart_conflict", "holdId": first["hold"]["id"]}, second
assert query(f"""select string_agg(seat_id,',' order by seat_id) from sb_hold.seats
    where event_id='{event}' and active_hold='{first["hold"]["id"]}';""") == "a,b"
print("Cart same-session race: second edit waits, stale expectation rejected, first edit preserved.")

event = "cart-race-union"
a = json.loads(query(mutation(event, "a", ["a"], "initial-add")))["hold"]["id"]
b = json.loads(query(mutation(event, "b", ["b"], "initial-add")))["hold"]["id"]
first, second = race(
    mutation(event, "a", ["b"], "first-swap", a, True),
    mutation(event, "b", ["a"], "second-swap", b),
    "first-swap", "second-swap", "Lock/transactionid",
)
assert first == {"ok": False, "code": "held", "seatIds": ["b"]}, first
assert second == {"ok": False, "code": "held", "seatIds": ["a"]}, second
assert query(f"""select string_agg(active_hold::text,',' order by seat_id) from sb_hold.seats
    where event_id='{event}' and active_hold is not null;""") == f"{a},{b}"
print("Cart overlapping union race: canonical locks serialize both swaps and preserve both carts.")
