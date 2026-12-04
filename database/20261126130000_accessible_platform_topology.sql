-- Demo geometry moved II-2 row 1 positions 1..4 to a separate aisle landing.
-- Preserve identity, prices, statuses, pair metadata and every active hold.
begin;
-- Match quote/create lock order: event before seat rows.
select id from sb_hold.events where id in ('enea-demo','enea-demo-alt') order by id for update;
with changed as (
 update sb_hold.seats set run_id='accessible-II-2-r1',run_order=number-1
 where event_id in ('enea-demo','enea-demo-alt') and section_id='II-2'
   and row=1 and number between 1 and 4
   and (run_id,run_order) is distinct from ('accessible-II-2-r1',number-1)
 returning event_id
)
update sb_hold.events e set version=e.version+1
where exists(select 1 from changed c where c.event_id=e.id);
do $$ begin
 if (select count(*) from sb_hold.seats where event_id in ('enea-demo','enea-demo-alt')
  and section_id='II-2' and row=1 and number between 1 and 4
  and run_id='accessible-II-2-r1' and run_order=number-1)<>8 then
  raise exception 'ACCESSIBLE_PLATFORM_TOPOLOGY_INCOMPLETE';
 end if;
end $$;
commit;
