"""Verify the demo terrace migration on the owned real PostgreSQL fixture."""
import json,re,subprocess,sys
from pathlib import Path
from postgres_test_transport import psql_command

instance,database=sys.argv[1:]
psql=psql_command(instance,database)
root=Path(__file__).resolve().parent.parent
migration=(root/'database/20261130203231_accessible_terraces.sql').read_text()
body=re.sub(r'(?im)^(begin|commit);\s*$', '', migration)
def query(sql,ok=True):
    p=subprocess.run(psql,input=sql,text=True,capture_output=True,timeout=20)
    if ok and p.returncode:raise AssertionError(p.stderr)
    return p

def state():
    return json.loads(query("""select jsonb_agg(x order by id) from (
      select e.id,e.version,count(s.*) seats,sum(s.price_minor) prices,
       md5(string_agg(s.seat_id,',' order by s.seat_id collate "C")) ids,
       count(*) filter(where s.kind='wheelchair_bay') bays,
       count(*) filter(where s.kind='companion_seat') companions
      from sb_hold.events e join sb_hold.seats s on s.event_id=e.id
      where e.id in ('enea-demo','enea-demo-alt') group by e.id,e.version) x;""").stdout)

before=state()
# A failed migration must roll back both its catalog changes and this isolated guard fixture.
held="""begin;
 insert into sb_hold.holds(id,event_id,session_hash,expires_at,items,subtotal_minor,version,currency,idempotency_key,request_hash)
 select 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','enea-demo',repeat('7',64),clock_timestamp()+interval '10 minutes',
 '[{"seatId":"II-2-1-1","ticketTypeId":"standard","priceMinor":8500}]',8500,version,'PLN','terrace-guard-fixture',decode(repeat('a',64),'hex')
 from sb_hold.events where id='enea-demo';
 update sb_hold.seats set active_hold='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',expires_at=clock_timestamp()+interval '10 minutes'
 where event_id='enea-demo' and seat_id='II-2-1-1';
"""
for fixture in [held,"begin;update sb_hold.seats set state='sold' where event_id='enea-demo' and seat_id='I-3-23-35';"]:
    rejected=query(fixture+body+'rollback;',False)
    assert rejected.returncode and 'ACCESSIBLE_TERRACE_SEAT_RESERVED' in rejected.stderr,rejected.stderr
    assert state()==before,'Guard rejection changed a catalog'
query(migration)
after=state()
for old,new in zip(before,after):
    assert (old['id'],old['seats'],old['prices'],old['ids'])==(new['id'],new['seats'],new['prices'],new['ids'])
    assert new['version']==old['version']+1 and new['bays']==4 and new['companions']==4,new
rows=json.loads(query("""select jsonb_agg(jsonb_build_object('id',seat_id,'kind',kind,'row',row,'pair',pair_id,'paired',paired_seat_id) order by seat_id)
 from sb_hold.seats where event_id='enea-demo' and kind<>'seat';""").stdout)
expected=[]
for sector in ['I-3','III-3']:
    for number in [35,36,37,38]:
        expected.append({'id':f'{sector}-23-{number}','kind':'wheelchair_bay' if number%2 else 'companion_seat',
          'row':23,'pair':f'{sector}-r23-p{(number-35)//2+1}', 'paired':f'{sector}-23-{number+1 if number%2 else number-1}'})
assert rows==expected,(rows,expected)
assert query("select count(*) from sb_hold.seats where event_id in ('enea-demo','enea-demo-alt') and seat_id in ('II-2-1-1','II-2-1-2','II-2-1-3','II-2-1-4','III-2-1-1','III-2-1-2','III-2-1-3','III-2-1-4') and kind='seat' and pair_id is null and paired_seat_id is null;").stdout.strip()=='16'
version=next(e['version'] for e in after if e['id']=='enea-demo')
request=f"select public.sb_sync_cart('enea-demo',repeat('8',64),'[{{\"seatId\":\"I-3-23-35\",\"ticketTypeId\":\"standard\"}},{{\"seatId\":\"I-3-23-36\",\"ticketTypeId\":\"standard\"}}]',{version},null,'terrace-pair-proof',false);"
result=json.loads(query(request).stdout)
assert result['ok'] and result['hold']['status']=='active',result
assert [i['kind'] for i in result['hold']['items']]==['wheelchair_bay','companion_seat'],result
snapshot=query(f"select public.sb_get_hold('{result['hold']['id']}',repeat('8',64));").stdout.strip()
query(migration)
assert state()==after,'Migration replay changed catalog version'
assert query(f"select public.sb_get_hold('{result['hold']['id']}',repeat('8',64));").stdout.strip()==snapshot,'Replay changed an active new pair'
assert json.loads(query(f"select public.sb_release_hold('{result['hold']['id']}',repeat('8',64));").stdout)['hold']['status']=='released'
print(json.dumps({'proof':'real owned PostgreSQL','terraceMigration':True,'blockedActiveAndSold':True,'catalogIdsPricesCountPreserved':True,'versionBumpedOnce':True,'newTypedRows':rows,'oldTypedRowsRestored':16,'newCartPairConfirmed':True,'replayPreservesActivePair':True,'cleanup':True}),flush=True)
