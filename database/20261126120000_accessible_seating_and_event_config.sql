-- Accessible demo inventory and backend-owned event configuration.
-- This stays in the private sb_hold schema; only the existing sanitized RPC is exposed.
begin;

alter table sb_hold.events
  add column if not exists companion_policy text not null default 'optional'
    check (companion_policy in ('optional','requires_pair')),
  add column if not exists default_ticket_type_id text collate "C" not null default 'standard'
    check (default_ticket_type_id ~ '^[A-Za-z0-9_-]{1,128}$');

alter table sb_hold.seats
  add column if not exists kind text not null default 'seat'
    check (kind in ('seat','wheelchair_bay','companion_seat')),
  add column if not exists pair_id text collate "C",
  add column if not exists paired_seat_id text collate "C";

do $$
begin
 if not exists (select 1 from pg_constraint where conrelid='sb_hold.seats'::regclass and conname='seats_accessible_relation_check') then
  alter table sb_hold.seats add constraint seats_accessible_relation_check check (
   (kind='seat' and pair_id is null and paired_seat_id is null)
   or (kind<>'seat' and pair_id~'^[A-Za-z0-9_-]{1,128}$'
    and paired_seat_id~'^[A-Za-z0-9_-]{1,128}$' and paired_seat_id<>seat_id));
 end if;
 if not exists (select 1 from pg_constraint where conrelid='sb_hold.seats'::regclass and conname='seats_paired_seat_fk') then
  alter table sb_hold.seats add constraint seats_paired_seat_fk foreign key(event_id,paired_seat_id)
   references sb_hold.seats(event_id,seat_id) deferrable initially deferred;
 end if;
end;
$$;

create unique index if not exists seats_accessible_pair_kind_idx
  on sb_hold.seats (event_id, pair_id, kind) where pair_id is not null;

create temporary table sb_accessible_changed(event_id text primary key) on commit drop;

with changed as (update sb_hold.events set
  companion_policy = case id when 'enea-demo' then 'requires_pair' else 'optional' end,
  default_ticket_type_id = 'standard'
where id in ('enea-demo','enea-demo-alt') and (
  companion_policy is distinct from case id when 'enea-demo' then 'requires_pair' else 'optional' end
  or default_ticket_type_id is distinct from 'standard'
) returning id)
insert into sb_accessible_changed select id from changed on conflict do nothing;

with fixture(event_id,seat_id,kind,pair_id,paired_seat_id) as (
 values
  ('enea-demo','II-2-1-1','wheelchair_bay','II-2-r1-p1','II-2-1-2'),
  ('enea-demo','II-2-1-2','companion_seat','II-2-r1-p1','II-2-1-1'),
  ('enea-demo','II-2-1-3','wheelchair_bay','II-2-r1-p2','II-2-1-4'),
  ('enea-demo','II-2-1-4','companion_seat','II-2-r1-p2','II-2-1-3'),
  ('enea-demo','III-2-1-1','wheelchair_bay','III-2-r1-p1','III-2-1-2'),
  ('enea-demo','III-2-1-2','companion_seat','III-2-r1-p1','III-2-1-1'),
  ('enea-demo','III-2-1-3','wheelchair_bay','III-2-r1-p2','III-2-1-4'),
  ('enea-demo','III-2-1-4','companion_seat','III-2-r1-p2','III-2-1-3'),
  ('enea-demo-alt','II-2-1-1','wheelchair_bay','II-2-r1-p1','II-2-1-2'),
  ('enea-demo-alt','II-2-1-2','companion_seat','II-2-r1-p1','II-2-1-1'),
  ('enea-demo-alt','II-2-1-3','wheelchair_bay','II-2-r1-p2','II-2-1-4'),
  ('enea-demo-alt','II-2-1-4','companion_seat','II-2-r1-p2','II-2-1-3'),
  ('enea-demo-alt','III-2-1-1','wheelchair_bay','III-2-r1-p1','III-2-1-2'),
  ('enea-demo-alt','III-2-1-2','companion_seat','III-2-r1-p1','III-2-1-1'),
  ('enea-demo-alt','III-2-1-3','wheelchair_bay','III-2-r1-p2','III-2-1-4'),
  ('enea-demo-alt','III-2-1-4','companion_seat','III-2-r1-p2','III-2-1-3')
), changed as (
 update sb_hold.seats as s set kind=f.kind,pair_id=f.pair_id,paired_seat_id=f.paired_seat_id
 from fixture as f where (s.event_id,s.seat_id)=(f.event_id,f.seat_id)
   and (s.kind,s.pair_id,s.paired_seat_id) is distinct from (f.kind,f.pair_id,f.paired_seat_id)
 returning s.event_id
)
insert into sb_accessible_changed select distinct event_id from changed on conflict do nothing;

update sb_hold.events as e set version=e.version+1
where exists (select 1 from sb_accessible_changed changed where changed.event_id=e.id);

do $$
begin
 if (select count(*) from sb_hold.seats where event_id in ('enea-demo','enea-demo-alt') and kind <> 'seat') <> 16 then
  raise exception 'ACCESSIBLE_FIXTURE_INCOMPLETE';
 end if;
 if exists (select 1 from sb_hold.events as e where not exists (
  select 1 from sb_hold.ticket_types as t where t.event_id=e.id and t.id=e.default_ticket_type_id
 ) and e.id in ('enea-demo','enea-demo-alt')) then
  raise exception 'DEFAULT_TICKET_TYPE_MISSING';
 end if;
end;
$$;

create or replace function sb_hold.lock_quote_seats(
  p_event_id text, p_seat_ids text[], p_prevent_single boolean
)
returns jsonb language plpgsql set search_path = pg_catalog as $$
declare v_run_ids text[]:=array[]::text[];v_failed_ids text[];v_now timestamptz;
begin
 if p_prevent_single then select array(select distinct run_id from sb_hold.seats where event_id=p_event_id and seat_id=any(p_seat_ids)) into v_run_ids;end if;
 perform seat_id from sb_hold.seats where event_id=p_event_id and (seat_id=any(p_seat_ids) or run_id=any(v_run_ids)) order by seat_id for update;
 v_now:=clock_timestamp();
 select array_agg(ids.seat_id order by ids.seat_id collate "C") into v_failed_ids from unnest(p_seat_ids) ids(seat_id)
 left join sb_hold.seats s on s.event_id=p_event_id and s.seat_id=ids.seat_id where s.seat_id is null or s.state<>'available';
 if v_failed_ids is not null then return jsonb_build_object('ok',false,'code','unavailable','seatIds',v_failed_ids);end if;
 if (select companion_policy from sb_hold.events where id=p_event_id)='requires_pair' then
  select array_agg(seat_id order by seat_id) into v_failed_ids from sb_hold.seats
   where event_id=p_event_id and seat_id=any(p_seat_ids) and kind='companion_seat' and paired_seat_id<>all(p_seat_ids);
  if v_failed_ids is not null then return jsonb_build_object('ok',false,'code','companion_requires_bay','seatIds',v_failed_ids);end if;
 end if;
 select array_agg(seat_id order by seat_id) into v_failed_ids from sb_hold.seats where event_id=p_event_id and seat_id=any(p_seat_ids) and expires_at>v_now;
 if v_failed_ids is not null then return jsonb_build_object('ok',false,'code','held','seatIds',v_failed_ids);end if;
 if cardinality(v_run_ids)>0 then
  with availability as (
   select seat_id,run_id,run_order::bigint position,state='available' and (expires_at is null or expires_at<=v_now) free_before,seat_id<>all(p_seat_ids) remaining
   from sb_hold.seats where event_id=p_event_id and run_id=any(v_run_ids)
  ), adjacency as (
   select seat_id,position,free_before and remaining free_after,
    lag(case when free_before then position end) over physical_run previous_before,lead(case when free_before then position end) over physical_run next_before,
    lag(case when free_before and remaining then position end) over physical_run previous_after,lead(case when free_before and remaining then position end) over physical_run next_after
   from availability window physical_run as (partition by run_id order by position)
  ) select array_agg(seat_id order by seat_id) into v_failed_ids from adjacency where free_after
    and (previous_before=position-1 or next_before=position+1) and previous_after is distinct from position-1 and next_after is distinct from position+1;
  if v_failed_ids is not null then return jsonb_build_object('ok',false,'code','single_seat_gap','seatIds',v_failed_ids);end if;
 end if;
 return null;
end;
$$;

create or replace function sb_hold.quote_snapshot(p_event sb_hold.events,p_session_hash text,p_items jsonb,p_avoid_single boolean)
returns table(items jsonb,subtotal_minor numeric,request_hash bytea) language plpgsql set search_path=pg_catalog as $$
begin
 perform t.id from sb_hold.ticket_types t where t.event_id=p_event.id and t.id in (select value->>'ticketTypeId' from jsonb_array_elements(p_items)) order by t.id for share;
 return query with selected as (
  select s.seat_id,s.price_minor base_price,s.kind,s.pair_id,s.paired_seat_id,t.id type_id,t.label,t.sort_order,t.adjustment_minor,
   greatest(0,s.price_minor::numeric+t.adjustment_minor) price_minor
  from jsonb_to_recordset(p_items) choices("seatId" text,"ticketTypeId" text)
  join sb_hold.seats s on s.event_id=p_event.id and s.seat_id=choices."seatId"
  join sb_hold.ticket_types t on t.event_id=p_event.id and t.id=choices."ticketTypeId"
 ) select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('seatId',seat_id,'ticketTypeId',type_id,'priceMinor',price_minor,
   'kind',nullif(kind,'seat'),'pairId',pair_id,'pairedSeatId',paired_seat_id)) order by seat_id),sum(price_minor),
  sha256(convert_to(jsonb_build_array(p_event.id,p_session_hash,p_event.version,p_event.currency,p_event.min_seats,p_event.max_seats,
   p_event.prevent_single,p_event.companion_policy,p_event.default_ticket_type_id,p_avoid_single,
   jsonb_agg(jsonb_build_array(seat_id,type_id,base_price,label,sort_order,adjustment_minor,kind,pair_id,paired_seat_id) order by seat_id))::text,'UTF8'))
 from selected having count(*)=jsonb_array_length(p_items);
end;
$$;

create or replace function public.sb_inventory(p_event_id text,p_section_id text default null)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce((select jsonb_build_object(
  'ok',true,'eventId',e.id,'status',e.status,'version',e.version,'currency',e.currency,'maxSeats',e.max_seats,
  'holdSeconds',e.hold_seconds,'preventSingle',e.prevent_single,
  'selectionPolicy',jsonb_build_object('minSeats',e.min_seats,'maxSeats',e.max_seats,'companionPolicy',e.companion_policy),
  'ticketTypes',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label,'adjustmentMinor',t.adjustment_minor) order by t.sort_order,t.id) from sb_hold.ticket_types t where t.event_id=e.id),'[]'::jsonb),
  'defaultTicketTypeId',e.default_ticket_type_id
 ) || case when p_section_id is null then jsonb_build_object('sections',coalesce((select jsonb_agg(jsonb_build_object(
   'sectionId',section_id,'total',total,'available',available,'minPriceMinor',min_price) order by section_id) from (
    select s.section_id,count(*) total,count(*) filter(where a.free) available,min(s.price_minor) filter(where a.free) min_price
    from sb_hold.seats s cross join lateral(values(s.state='available' and (s.expires_at is null or s.expires_at<=statement_timestamp()))) a(free)
    where s.event_id=e.id group by s.section_id) sections),'[]'::jsonb))
  else jsonb_build_object('seats',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'seatId',s.seat_id,'sectionId',s.section_id,'row',s.row,'number',s.number,'runId',s.run_id,'runOrder',s.run_order,
   'priceMinor',s.price_minor,'status',case when s.state='available' and s.expires_at>statement_timestamp() then 'held' else s.state end,
   'kind',nullif(s.kind,'seat'),'pairId',s.pair_id,'pairedSeatId',s.paired_seat_id)) order by s.row,s.number,s.seat_id)
   from sb_hold.seats s where s.event_id=e.id and s.section_id=p_section_id),'[]'::jsonb)) end
  from sb_hold.events e where e.id=p_event_id),jsonb_build_object('ok',false,'code','not_found'));
$$;

revoke all on function sb_hold.lock_quote_seats(text,text[],boolean),sb_hold.quote_snapshot(sb_hold.events,text,jsonb,boolean),public.sb_inventory(text,text) from public,anon,authenticated,service_role;
grant execute on function public.sb_inventory(text,text) to service_role;

commit;
