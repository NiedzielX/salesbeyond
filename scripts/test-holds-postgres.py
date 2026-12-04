"""Run real hold/RLS/race tests in an owned ephemeral Postgres, without cloud access."""
import json,re,subprocess,time,uuid,os,tempfile
from postgres_test_transport import psql_command
from pathlib import Path

root=Path(__file__).resolve().parent.parent
image='postgres@sha256:ef257d85f76e48da1c64832459b59fcaba1a4dac97bf5d7450c77753542eee94'
name='sb-holds-test-'+uuid.uuid4().hex[:10]
created=None
native_bin=os.environ.get('SALESBEYOND_PG_NATIVE_BIN')
native_directory=None
native_started=False


def command(args,**kwargs):
    return subprocess.run(args,text=True,check=True,**kwargs)

def sql(text):
    return command(psql_command(name,'hold_test'),input=text,capture_output=True)

try:
    if native_bin:
        native_bin=Path(native_bin).resolve()
        if not (native_bin/'postgres').is_file(): raise RuntimeError('Missing native PostgreSQL binary')
        native_directory=tempfile.TemporaryDirectory(prefix=name+'-',dir='/tmp')
        native_root=Path(native_directory.name)
        data=native_root/'data';socket=native_root/'socket';socket.mkdir(mode=0o700)
        os.environ['SALESBEYOND_PG_NATIVE_SOCKET']=str(socket)
        shared=command([str(native_bin/'pg_config'),'--sharedir'],capture_output=True).stdout.strip()
        command([str(native_bin/'initdb'),'-D',str(data),'-U','postgres','--auth=trust','--encoding=UTF8','--locale=C','-L',shared],capture_output=True)
        command([str(native_bin/'pg_ctl'),'-D',str(data),'-l',str(native_root/'postgres.log'),'-o',
                 f"-c listen_addresses='' -k {socket} -p 56417 -c fsync=off -c shared_buffers=32MB",'-w','start'],capture_output=True)
        native_started=True
        command(psql_command(name,'postgres'),input='create database hold_test;',capture_output=True)
    else:
        # Never pull implicitly or allocate a second image while checking a cached fixture.
        command(['docker','image','inspect',image],capture_output=True)
        created=command(['docker','run','--pull','never','--detach','--name',name,'--label','salesbeyond.test=true','--network','none','--read-only','--tmpfs','/var/lib/postgresql/data:rw,size=180m','--tmpfs','/var/run/postgresql:rw','--tmpfs','/tmp:rw','-e','POSTGRES_PASSWORD=local-test-only','-e','POSTGRES_DB=hold_test',image],capture_output=True).stdout.strip()
        if not re.fullmatch('[0-9a-f]{64}',created): raise RuntimeError('Unexpected Docker container identifier')
        for _ in range(60):
            ready=subprocess.run(psql_command(name,'hold_test'),input='select 1;',capture_output=True,text=True).returncode==0
            if ready: break
            time.sleep(.2)
        else: raise RuntimeError('Postgres did not become ready')
    pg_version=sql('show server_version;').stdout.strip()
    sql('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;')
    sql((root/'database/001-seat-holds.sql').read_text())
    sql('alter default privileges in schema public grant execute on functions to anon, authenticated;')
    sql((root/'database/20261120112649_own_current_hold.sql').read_text())
    print('Migrations: passed on PostgreSQL '+pg_version,flush=True)
    seed=command(['node','--experimental-strip-types',str(root/'scripts/export-demo-inventory.mjs')],capture_output=True).stdout
    sql(seed)
    count=sql("select count(*) from sb_hold.seats where event_id='enea-demo';").stdout.strip()
    if count!='38078': raise AssertionError('Full demo inventory count mismatch: '+count)
    sql("select public.sb_create_hold('enea-demo',repeat('e',64),array(select seat_id from sb_hold.seats where event_id='enea-demo' and state='available' order by seat_id limit 2),1,'seed-proof');")
    try:
        sql(seed)
        raise AssertionError('Seed unexpectedly overwrote an existing event')
    except subprocess.CalledProcessError as error:
        if 'DEMO_CATALOG_EXISTS' not in error.stderr: raise
    preserved=sql("select count(*) from sb_hold.seats where event_id='enea-demo' and active_hold is not null;").stdout.strip()
    if preserved!='2': raise AssertionError('Repeated seed changed live hold pointers')
    print('Full 38,078-seat canonical seed: passed; duplicate seed refused, live hold preserved',flush=True)
    alt_migration=(root/'database/20261124120000_enea_demo_alt.sql').read_text()
    sql(alt_migration)
    proof="""
    select case when
      (select count(*) from sb_hold.seats where event_id='enea-demo-alt') = 38078
      and (select status='open' and currency='PLN' and version=1 and max_seats=10 and hold_seconds=600
        and not prevent_single from sb_hold.events where id='enea-demo-alt')
      and not exists (
        select 1 from sb_hold.seats a join sb_hold.seats b using (seat_id)
        where a.event_id='enea-demo' and b.event_id='enea-demo-alt'
          and (a.section_id,a.row,a.number,a.run_id,a.run_order,a.state)
            is distinct from (b.section_id,b.row,b.number,b.run_id,b.run_order,b.state)
      )
      and not exists (
        select 1 from sb_hold.seats a join sb_hold.seats b using (seat_id)
        where a.event_id='enea-demo' and b.event_id='enea-demo-alt'
          and b.price_minor <> round(a.price_minor::numeric * 1.2 / 100)::integer * 100
      )
      and not exists (
        select 1 from sb_hold.seats a left join sb_hold.seats b
          on b.event_id='enea-demo-alt' and b.seat_id=a.seat_id
        where a.event_id='enea-demo' and b.seat_id is null
      )
      and not exists (
        select 1 from sb_hold.seats b left join sb_hold.seats a
          on a.event_id='enea-demo' and a.seat_id=b.seat_id
        where b.event_id='enea-demo-alt' and a.seat_id is null
      )
      and (select count(*)=2 from sb_hold.seats where event_id='enea-demo' and active_hold is not null)
    then 'passed' else 'failed' end;
    """
    if sql(proof).stdout.strip()!='passed': raise AssertionError('Second event copy or source hold preservation failed')
    sql("select public.sb_create_hold('enea-demo-alt',repeat('f',64),array(select seat_id from sb_hold.seats where event_id='enea-demo-alt' and state='available' order by seat_id limit 2),1,'alt-proof');")
    sql(alt_migration)
    idempotency=sql("select (select count(*)=38078 from sb_hold.seats where event_id='enea-demo-alt') and (select count(*)=2 from sb_hold.seats where event_id='enea-demo-alt' and active_hold is not null) and (select count(*)=2 from sb_hold.seats where event_id='enea-demo' and active_hold is not null);").stdout.strip()
    if idempotency!='t': raise AssertionError('Rerunning event migration changed inventory or active holds')
    print('Second event migration: copied 38,078 seats with rounded +20% prices; rerun preserved both events’ holds',flush=True)
    b5a_migration=(root/'database/20261125105833_ticket_types_and_quotes.sql').read_text()
    sql(b5a_migration)
    for index_migration in sorted((root/'database').glob('*_foreign_key_index.sql')):
        sql(index_migration.read_text())
    b2_migration=(root/'database/20261126120000_accessible_seating_and_event_config.sql').read_text()
    sql(b2_migration)
    sql((root/'database/tests.sql').read_text())
    print('SQL behavior, snapshots, expiry, policy and RLS fixtures: passed (rolled back)',flush=True)
    active_v2=json.loads(sql("""
    with quoted as (
      select public.sb_quote_v2('enea-demo',repeat('d',64),jsonb_build_array(
        jsonb_build_object('seatId',(select seat_id from sb_hold.seats where event_id='enea-demo'
          and state='available' and active_hold is null and kind='seat' order by seat_id limit 1),'ticketTypeId','reduced')
      ),3,false) as result
    )
    select public.sb_create_hold_v2('enea-demo',repeat('d',64),(result#>>'{quote,quoteToken}')::uuid,'b5a-proof') from quoted;
    """).stdout.strip())['hold']
    sql(b5a_migration)
    sql(b2_migration)
    assert json.loads(sql("select public.sb_current_hold('enea-demo',repeat('d',64));").stdout)['hold']==active_v2
    assert sql("""
      select (select count(*)=6 from sb_hold.ticket_types)
        and (select count(*)=1 and bool_and(consumed_hold_id is not null) from sb_hold.quotes)
        and (select count(*)=2 and bool_and(version=3) from sb_hold.events
          where id in ('enea-demo','enea-demo-alt'))
        and (select count(*)=2 from sb_hold.holds where idempotency_key in ('seed-proof','alt-proof') and version=1
          and status='active' and not (items->0 ? 'ticketTypeId'))
        and (select count(*)=5 from sb_hold.seats where active_hold is not null);
    """).stdout.strip()=='t', 'B5a rerun changed the catalog or active holds'
    # Repair one fixture's changed price and policy, bumping that event exactly once.
    sql("""
      update sb_hold.ticket_types set adjustment_minor=1 where event_id='enea-demo-alt' and id='reduced';
      update sb_hold.events set min_seats=1 where id='enea-demo-alt';
    """)
    sql(b5a_migration)
    sql(b5a_migration)
    # B5a replaces the quote helpers. Restore the later accessibility definitions
    # after exercising the older migration's rerun behavior.
    sql(b2_migration)
    assert sql("""
      select (select version=3 from sb_hold.events where id='enea-demo')
        and (select version=4 and min_seats=2 from sb_hold.events where id='enea-demo-alt')
        and (select adjustment_minor=-1500 from sb_hold.ticket_types where event_id='enea-demo-alt' and id='reduced');
    """).stdout.strip()=='t', 'Version must change once per actual event catalog change'
    print('B5a migration: six event-scoped types; reruns preserved snapshots and bumped only a changed event once',flush=True)
    platform_migration=(root/'database/20261126130000_accessible_platform_topology.sql').read_text()
    # Reproduce the production topology before relocation, rather than relying
    # on the newly authored geometry used by this run's generated seed.
    sql("""update sb_hold.seats set run_id='platform-legacy-II-2-r1',run_order=number-1
      where event_id in ('enea-demo','enea-demo-alt') and section_id='II-2' and row=1 and number<=26;""")
    session="encode(sha256('platform-topology-test'::bytea),'hex')"
    version=sql("select version from sb_hold.events where id='enea-demo';").stdout.strip()
    quote=json.loads(sql(f"select public.sb_quote_v2('enea-demo',{session},'[{{\"seatId\":\"II-2-1-1\",\"ticketTypeId\":\"standard\"}},{{\"seatId\":\"II-2-1-2\",\"ticketTypeId\":\"standard\"}}]'::jsonb,{version},false);").stdout)
    assert quote['ok'], quote
    platform_hold=json.loads(sql(f"select public.sb_create_hold_v2('enea-demo',{session},'{quote['quote']['quoteToken']}'::uuid,'platform-topology-proof');").stdout)
    assert platform_hold['ok'], platform_hold
    versions=json.loads(sql("select jsonb_object_agg(id,version) from sb_hold.events where id in ('enea-demo','enea-demo-alt');").stdout)
    sql(platform_migration)
    sql(platform_migration)
    assert sql("""select count(*)=2 from (
      select event_id from sb_hold.seats where event_id in ('enea-demo','enea-demo-alt')
        and section_id='II-2' and row=1 and number<=26
      group by event_id having count(distinct run_id)=2
    ) repaired;""").stdout.strip()=='t'
    for event_id,previous_version in versions.items():
        assert int(sql(f"select version from sb_hold.events where id='{event_id}';").stdout)==previous_version+1
    assert json.loads(sql(f"select public.sb_current_hold('enea-demo',{session});").stdout)['hold']==platform_hold['hold']
    assert json.loads(sql("select public.sb_current_hold('enea-demo',repeat('d',64));").stdout)['hold']==active_v2
    assert json.loads(sql(f"select public.sb_release_hold('{platform_hold['hold']['id']}'::uuid,{session});").stdout)['hold']['status']=='released'
    print('Accessible platform topology: idempotent, versioned, active pair hold and legacy hold preserved',flush=True)
    legacy_fixtures=(root/'database/tests.sql').read_text()
    sql(legacy_fixtures)
    print('Legacy SQL fixture baseline: passed immediately before checkout migration (rolled back)',flush=True)
    checkout_migration, = (root/'database').glob('*_checkout_reservations.sql')
    sql(checkout_migration.read_text())
    assert json.loads(sql(f"select public.sb_current_hold('enea-demo',{session});").stdout) == {
        'ok': False, 'code': 'not_found'
    }
    assert json.loads(sql("select public.sb_current_hold('enea-demo',repeat('d',64));").stdout)['hold']==active_v2
    sql(legacy_fixtures)
    print('Checkout migration: existing active v2 snapshot and legacy SQL fixtures preserved',flush=True)
    command(['python3',str(root/'scripts/test-holds-concurrency.py'),name,'hold_test'])
    command(['python3',str(root/'scripts/test-checkout-postgres.py'),name,'hold_test'])
    cart_migration, = (root/'database').glob('*_atomic_cart_sync.sql')
    sql(cart_migration.read_text())
    sql((root/'database/cart-sync-tests.sql').read_text())
    print('Cart SQL: snapshots, deadline, idempotency, checkout fences and privileges passed (rolled back)',flush=True)
    command(['python3',str(root/'scripts/test-cart-concurrency.py'),name,'hold_test'])
    command(['python3',str(root/'scripts/test-accessible-terraces-postgres.py'),name,'hold_test'])
    orders_migration, = (root/'database').glob('*_buyer_order_history.sql')
    sql(orders_migration.read_text())
    command(['node','--experimental-strip-types',str(root/'scripts/test-checkout-api-postgres.mjs'),name,'hold_test'])
    single_seat_config=(root/'database/config/demo_single_seat_policy.sql').read_text()
    single_seat_phase=f"""
    begin;
    create temporary table demo_policy_before on commit drop as
      select e.id,e.version,e.min_seats,e.companion_policy,
        (to_jsonb(e)-'version'-'min_seats') as event_rest,
        (select count(*) from sb_hold.seats s where s.event_id=e.id) as seat_count,
        (select md5(string_agg(s.seat_id||':'||s.state||':'||coalesce(s.active_hold::text,''),',' order by s.seat_id))
          from sb_hold.seats s where s.event_id=e.id) as seat_signature,
        (select jsonb_agg(to_jsonb(t) order by t.id) from sb_hold.ticket_types t where t.event_id=e.id) as ticket_types
      from sb_hold.events e where e.id='enea-demo-alt';
    create temporary table demo_policy_holds_before on commit drop as
      select h.id,h.status,h.version,h.items from sb_hold.holds h where h.event_id='enea-demo-alt';
    {single_seat_config}
    {single_seat_config}
    do $$
    declare before_row record; current_row record;
    begin
      select * into before_row from demo_policy_before;
      select e.version,e.min_seats,e.companion_policy,(to_jsonb(e)-'version'-'min_seats') as event_rest,
        (select count(*) from sb_hold.seats s where s.event_id=e.id) as seat_count,
        (select md5(string_agg(s.seat_id||':'||s.state||':'||coalesce(s.active_hold::text,''),',' order by s.seat_id))
          from sb_hold.seats s where s.event_id=e.id) as seat_signature,
        (select jsonb_agg(to_jsonb(t) order by t.id) from sb_hold.ticket_types t where t.event_id=e.id) as ticket_types
      into current_row from sb_hold.events e where e.id='enea-demo-alt';
      if current_row.min_seats <> 1
        or current_row.version <> before_row.version + (case when before_row.min_seats is distinct from 1 then 1 else 0 end)
        or current_row.companion_policy is distinct from before_row.companion_policy
        or current_row.event_rest is distinct from before_row.event_rest
        or current_row.seat_count is distinct from before_row.seat_count
        or current_row.seat_signature is distinct from before_row.seat_signature
        or current_row.ticket_types is distinct from before_row.ticket_types
        or exists (select 1 from demo_policy_holds_before b left join sb_hold.holds h using (id)
          where (h.id,h.status,h.version,h.items) is distinct from (b.id,b.status,b.version,b.items)) then
        raise exception 'Demo single-seat config changed unrelated data or versioned more than once';
      end if;
    end;
    $$;
    do $$
    declare seat_id text; quote_result jsonb; hold_result jsonb; release_result jsonb; current_version bigint;
    begin
      select version into current_version from sb_hold.events where id='enea-demo-alt';
      select s.seat_id into seat_id from sb_hold.seats s where s.event_id='enea-demo-alt'
        and s.state='available' and s.active_hold is null and s.kind='seat' order by s.seat_id limit 1;
      quote_result := public.sb_quote_v2('enea-demo-alt',repeat('a',64),
        jsonb_build_array(jsonb_build_object('seatId',seat_id,'ticketTypeId','standard')),current_version,false);
      if quote_result->>'ok' <> 'true' then raise exception 'Single-seat quote failed: %',quote_result; end if;
      hold_result := public.sb_create_hold_v2('enea-demo-alt',repeat('a',64),
        (quote_result#>>'{{quote,quoteToken}}')::uuid,'single-seat-config-proof');
      if hold_result->>'ok' <> 'true' then raise exception 'Single-seat hold failed: %',hold_result; end if;
      release_result := public.sb_release_hold((hold_result#>>'{{hold,id}}')::uuid,repeat('a',64));
      if release_result->>'ok' <> 'true' or release_result#>>'{{hold,status}}' <> 'released' then
        raise exception 'Single-seat hold cleanup failed: %',release_result;
      end if;
    end;
    $$;
    rollback;
    """
    sql(single_seat_phase)
    print('Demo single-seat data config: idempotent version bump; single-seat quote/hold/release passed and rolled back',flush=True)
    print(json.dumps({'result':'passed','database':'local ephemeral PostgreSQL '+pg_version,'cloudApplied':False}),flush=True)
except subprocess.CalledProcessError as error:
    if error.stderr: print(error.stderr)
    raise
finally:
    if native_started:
        subprocess.run([str(native_bin/'pg_ctl'),'-D',str(Path(native_directory.name)/'data'),'-m','immediate','-w','stop'],capture_output=True,check=False)
    if native_directory: native_directory.cleanup()
    if created and re.fullmatch('[0-9a-f]{64}',created):
        subprocess.run(['docker','rm','-f',created],capture_output=True,check=False)
