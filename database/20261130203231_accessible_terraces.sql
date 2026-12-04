-- Move the demo accessible pairs to the tier-2 terraces on stands I and III.
-- The existing seats keep their IDs, section/row/number, prices, and states.
begin;

do $$
declare
  v_events text[] := array['enea-demo', 'enea-demo-alt'];
  v_now timestamptz;
begin
  -- Catalog writers and reservation creation take the event locks first.
  perform id from sb_hold.events where id = any(v_events) order by id for update;
  if (select count(*) from sb_hold.events where id = any(v_events)) <> 2 then
    raise exception 'ACCESSIBLE_TERRACE_EVENTS_MISSING';
  end if;

  create temporary table sb_terrace_targets on commit drop as
  with target_sections(section_id, row_number, first_seat, last_seat, is_terrace) as (
    values ('II-2', 1, 1, 4, false), ('III-2', 1, 1, 4, false),
           ('I-3', 23, 35, 38, true), ('III-3', 23, 35, 38, true)
  )
  select s.event_id, s.seat_id,
    case when not t.is_terrace then 'seat'
      when n.offset_in_group % 2 = 0 then 'wheelchair_bay' else 'companion_seat' end as kind,
    case when t.is_terrace then concat(s.section_id, '-r', s.row, '-p', n.offset_in_group / 2 + 1) end as pair_id,
    case when t.is_terrace then concat(s.section_id, '-', s.row, '-', s.number +
      case when n.offset_in_group % 2 = 0 then 1 else -1 end) end as paired_seat_id,
    case when t.is_terrace then concat('accessible-', s.section_id, '-r', s.row)
      when s.section_id = 'II-2' then neighbor.run_id else s.run_id end as run_id,
    case when t.is_terrace then n.offset_in_group
      when s.section_id = 'II-2' then neighbor.run_order - (5 - s.number) else s.run_order end as run_order
  from sb_hold.seats s
  join target_sections t on s.section_id = t.section_id and s.row = t.row_number
    and s.number between t.first_seat and t.last_seat
  cross join lateral (select s.number - t.first_seat as offset_in_group) n
  left join sb_hold.seats neighbor on s.section_id = 'II-2' and not t.is_terrace
    and neighbor.event_id = s.event_id and neighbor.seat_id = 'II-2-1-5'
  where s.event_id = any(v_events) and s.seat_id = concat(s.section_id, '-', s.row, '-', s.number);

  if (select count(*) from sb_terrace_targets) <> 32
    or exists (select 1 from sb_terrace_targets where run_id is null or run_order is null or run_order < 0)
  then
    raise exception 'ACCESSIBLE_TERRACE_INVENTORY_INCOMPLETE';
  end if;

  -- An applied migration can be retried without touching later reservations.
  delete from sb_terrace_targets t using sb_hold.seats s
  where (s.event_id, s.seat_id) = (t.event_id, t.seat_id)
    and (s.kind, s.pair_id, s.paired_seat_id, s.run_id, s.run_order)
      is not distinct from (t.kind, t.pair_id, t.paired_seat_id, t.run_id, t.run_order);

  -- Lock affected seats in the same order used by hold and checkout operations.
  perform s.seat_id from sb_hold.seats s join sb_terrace_targets t using (event_id, seat_id)
    order by s.event_id, s.seat_id for update of s;
  v_now := clock_timestamp();
  if exists (
    select 1 from sb_hold.seats s join sb_terrace_targets t using (event_id, seat_id)
    where s.state = 'sold' or (s.expires_at > v_now and (s.active_hold is not null or s.active_order is not null))
  ) or exists (
    select 1 from sb_hold.checkout_orders o
    cross join lateral jsonb_array_elements(o.items) item
    join sb_terrace_targets t on t.event_id = o.event_id and t.seat_id = item->>'seatId'
    where o.event_id = any(v_events) and (
      o.status in ('paid', 'review_required')
      or (o.status in ('creating_checkout', 'checkout_unknown') and to_timestamp(o.requested_expires_at) > v_now)
      or (o.status = 'pending_payment' and o.expires_at > v_now)
    )
  ) then
    raise exception 'ACCESSIBLE_TERRACE_SEAT_RESERVED';
  end if;

  with changed as (
    update sb_hold.seats s set kind = t.kind, pair_id = t.pair_id, paired_seat_id = t.paired_seat_id,
      run_id = t.run_id, run_order = t.run_order
    from sb_terrace_targets t where (s.event_id, s.seat_id) = (t.event_id, t.seat_id)
    returning s.event_id
  )
  update sb_hold.events e set version = e.version + 1
    where e.id in (select event_id from changed);
end;
$$;

commit;
