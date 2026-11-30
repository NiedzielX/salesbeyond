-- Replace a session's cart in one transaction and preserve its original deadline.
begin;

create table sb_hold.cart_mutations (
  session_hash text collate "C" not null check (session_hash ~ '^[0-9a-f]{64}$'),
  event_id text collate "C" not null references sb_hold.events (id),
  idempotency_key text collate "C" not null check (idempotency_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  request_hash bytea not null check (octet_length(request_hash) = 32),
  result_hold_id uuid,
  failure jsonb,
  primary key (session_hash, event_id, idempotency_key),
  foreign key (event_id, result_hold_id) references sb_hold.holds (event_id, id)
);

create index cart_mutations_event_hold_idx on sb_hold.cart_mutations (event_id, result_hold_id);

alter table sb_hold.cart_mutations enable row level security;
revoke all on sb_hold.cart_mutations from public, anon, authenticated, service_role;

create function public.sb_sync_cart(
  p_event_id text, p_session_hash text, p_items jsonb, p_expected_version bigint,
  p_expected_hold_id uuid, p_idempotency_key text, p_avoid_single boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_event sb_hold.events%rowtype;
  v_hold sb_hold.holds%rowtype;
  v_prior sb_hold.cart_mutations%rowtype;
  v_items jsonb;
  v_target_ids text[];
  v_old_ids text[] := array[]::text[];
  v_run_ids text[] := array[]::text[];
  v_failed_ids text[];
  v_request_hash bytea;
  v_failure jsonb;
  v_snapshot jsonb;
  v_subtotal numeric;
  v_replacement_id uuid;
  v_expires_at timestamptz;
  v_now timestamptz;
begin
  -- The server checks this signature before advertising cart support.
  if num_nonnulls(p_event_id, p_session_hash, p_items, p_expected_version,
      p_expected_hold_id, p_idempotency_key, p_avoid_single) = 0 then
    return jsonb_build_object('ok', true, 'configured', true);
  end if;

  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_expected_version is null or p_expected_version not between 1 and 9007199254740991
    or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_avoid_single is null
    or jsonb_typeof(p_items) is distinct from 'array'
  then return jsonb_build_object('ok', false, 'code', 'invalid_request'); end if;

  if jsonb_array_length(p_items) > 10 or exists (
    select 1 from jsonb_array_elements(p_items) as i(item)
    where case when jsonb_typeof(item) <> 'object' then true else
      jsonb_typeof(item->'seatId') is distinct from 'string'
      or item->>'seatId' !~ '^[A-Za-z0-9_-]{1,128}$'
      or jsonb_typeof(item->'ticketTypeId') is distinct from 'string'
      or item->>'ticketTypeId' !~ '^[A-Za-z0-9_-]{1,128}$'
      or item - 'seatId' - 'ticketTypeId' <> '{}'::jsonb
    end
  ) then return jsonb_build_object('ok', false, 'code', 'invalid_request'); end if;

  select coalesce(jsonb_agg(item order by (item->>'seatId') collate "C"), '[]'::jsonb),
    coalesce(array_agg(distinct item->>'seatId'), array[]::text[])
    into v_items, v_target_ids from jsonb_array_elements(p_items) as i(item);
  if cardinality(v_target_ids) <> jsonb_array_length(p_items) then
    return jsonb_build_object('ok', false, 'code', 'invalid_request');
  end if;

  v_request_hash := sha256(convert_to(
    jsonb_build_array(p_expected_version, p_expected_hold_id, p_avoid_single, v_items)::text, 'UTF8'
  ));

  select * into v_event from sb_hold.events where id = p_event_id for share;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  perform sb_hold.checkout_lock_session(p_event_id, p_session_hash);

  select * into v_prior from sb_hold.cart_mutations
    where event_id = p_event_id and session_hash = p_session_hash and idempotency_key = p_idempotency_key;
  if found and v_prior.request_hash <> v_request_hash then
    return jsonb_build_object('ok', false, 'code', 'idempotency_key_reused');
  end if;

  -- Read the checkout fence under the shared event/session lock before any
  -- hold or seat locks. Clear cannot touch a seat transferred to checkout.
  v_now := clock_timestamp();
  if exists (
    select 1 from sb_hold.checkout_orders o
    where o.event_id = p_event_id and o.session_hash = p_session_hash
      and ((o.status = 'pending_payment' and o.expires_at > v_now)
        or (o.status in ('creating_checkout', 'checkout_unknown', 'review_required')
          and to_timestamp(o.requested_expires_at) > v_now)
        or (o.status = 'review_required' and exists (
          select 1 from sb_hold.seats s
          where s.event_id = o.event_id and s.active_order = o.id and s.expires_at > v_now
        )))
  ) then
    v_failure := jsonb_build_object('ok', false, 'code', 'active_order_exists');
    -- Bind a rejected request so a replay cannot edit the cart after checkout
    -- ends. Existing successes or failures keep their original ledger entry.
    if v_prior.idempotency_key is null then
      insert into sb_hold.cart_mutations (session_hash, event_id, idempotency_key, request_hash, failure)
        values (p_session_hash, p_event_id, p_idempotency_key, v_request_hash, v_failure);
    end if;
    return v_failure;
  end if;

  select * into v_hold from sb_hold.holds
    where event_id = p_event_id and session_hash = p_session_hash
      and status = 'active' and expires_at > v_now
    order by expires_at desc, id limit 1 for update;

  if v_prior.idempotency_key is not null then
    if v_prior.result_hold_id is distinct from v_hold.id then
      return jsonb_strip_nulls(jsonb_build_object('ok', false, 'code', 'cart_conflict', 'holdId', v_hold.id));
    end if;
    if v_prior.failure is not null then return v_prior.failure; end if;
    if v_hold.id is null then return jsonb_build_object('ok', true, 'hold', null); end if;
    v_now := clock_timestamp();
    if v_hold.expires_at <= v_now then
      return jsonb_build_object('ok', false, 'code', 'cart_conflict');
    end if;
    return sb_hold.result(v_hold, v_now);
  end if;

  <<mutation>>
  begin
    if v_hold.id is distinct from p_expected_hold_id then
      v_failure := jsonb_strip_nulls(jsonb_build_object('ok', false, 'code', 'cart_conflict', 'holdId', v_hold.id));
      exit mutation;
    end if;
    -- Availability or catalog changes must still allow release of the owned
    -- cart. Only a nonempty target creates a new catalog-priced snapshot.
    if cardinality(v_target_ids) > 0 and v_event.version <> p_expected_version then
      v_failure := jsonb_build_object('ok', false, 'code', 'catalog_changed');
      exit mutation;
    end if;
    if cardinality(v_target_ids) > 0 and v_event.status <> 'open' then
      v_failure := jsonb_build_object('ok', false, 'code', 'event_closed');
      exit mutation;
    end if;
    if cardinality(v_target_ids) > v_event.max_seats then
      v_failure := jsonb_build_object('ok', false, 'code', 'seat_limit', 'maxSeats', v_event.max_seats);
      exit mutation;
    end if;

    if v_hold.id is not null then
      select array_agg(item->>'seatId') into v_old_ids from jsonb_array_elements(v_hold.items) as i(item);
    end if;
    if v_event.prevent_single or p_avoid_single then
      select array(select distinct run_id from sb_hold.seats
        where event_id = p_event_id and seat_id = any (v_target_ids)) into v_run_ids;
    end if;

    -- Take the full union once in the same canonical seat order as legacy
    -- holds and checkout. Orphan checks also need every seat of a target run.
    perform seat_id from sb_hold.seats
      where event_id = p_event_id
        and (seat_id = any (v_old_ids || v_target_ids) or run_id = any (v_run_ids))
      order by seat_id for update;
    v_now := clock_timestamp();
    if v_hold.id is not null and v_hold.expires_at <= v_now then
      v_hold.id := null;
      v_failure := jsonb_build_object('ok', false, 'code', 'cart_conflict');
      exit mutation;
    end if;

    select array_agg(ids.seat_id order by ids.seat_id collate "C") into v_failed_ids
      from unnest(v_target_ids) as ids(seat_id)
      left join sb_hold.seats s on s.event_id = p_event_id and s.seat_id = ids.seat_id
      where s.seat_id is null or s.state <> 'available';
    if v_failed_ids is not null then
      v_failure := jsonb_build_object('ok', false, 'code', 'unavailable', 'seatIds', v_failed_ids);
      exit mutation;
    end if;

    if v_event.companion_policy = 'requires_pair' then
      select array_agg(seat_id order by seat_id) into v_failed_ids from sb_hold.seats
        where event_id = p_event_id and seat_id = any (v_target_ids)
          and kind = 'companion_seat' and paired_seat_id <> all (v_target_ids);
      if v_failed_ids is not null then
        v_failure := jsonb_build_object('ok', false, 'code', 'companion_requires_bay', 'seatIds', v_failed_ids);
        exit mutation;
      end if;
    end if;

    select array_agg(seat_id order by seat_id) into v_failed_ids from sb_hold.seats
      where event_id = p_event_id and seat_id = any (v_target_ids)
        and expires_at > v_now and (active_order is not null or active_hold is distinct from v_hold.id);
    if v_failed_ids is not null then
      v_failure := jsonb_build_object('ok', false, 'code', 'held', 'seatIds', v_failed_ids);
      exit mutation;
    end if;

    if cardinality(v_run_ids) > 0 then
      with availability as (
        select seat_id, run_id, run_order::bigint as position,
          state = 'available' and (expires_at is null or expires_at <= v_now
            or (v_hold.id is not null and active_hold = v_hold.id)) as free_before,
          seat_id <> all (v_target_ids) as remaining
        from sb_hold.seats where event_id = p_event_id and run_id = any (v_run_ids)
      ), adjacency as (
        select seat_id, position, free_before and remaining as free_after,
          lag(case when free_before then position end) over physical_run as previous_before,
          lead(case when free_before then position end) over physical_run as next_before,
          lag(case when free_before and remaining then position end) over physical_run as previous_after,
          lead(case when free_before and remaining then position end) over physical_run as next_after
        from availability window physical_run as (partition by run_id order by position)
      )
      select array_agg(seat_id order by seat_id) into v_failed_ids from adjacency
        where free_after and (previous_before = position - 1 or next_before = position + 1)
          and previous_after is distinct from position - 1 and next_after is distinct from position + 1;
      if v_failed_ids is not null then
        v_failure := jsonb_build_object('ok', false, 'code', 'single_seat_gap', 'seatIds', v_failed_ids);
        exit mutation;
      end if;
    end if;

    if cardinality(v_target_ids) > 0 then
      select items, subtotal_minor into v_snapshot, v_subtotal
        from sb_hold.quote_snapshot(v_event, p_session_hash, v_items, p_avoid_single);
      if not found then
        v_failure := jsonb_build_object('ok', false, 'code', 'invalid_ticket_type');
        exit mutation;
      end if;
      if v_subtotal not between 0 and 9007199254740991 then
        v_failure := jsonb_build_object('ok', false, 'code', 'invalid_price');
        exit mutation;
      end if;
    end if;

    v_now := clock_timestamp();
    if v_hold.id is not null and v_hold.expires_at <= v_now then
      v_hold.id := null;
      v_failure := jsonb_build_object('ok', false, 'code', 'cart_conflict');
      exit mutation;
    end if;

    if v_hold.id is not null then
      update sb_hold.holds set status = 'released' where id = v_hold.id;
      update sb_hold.seats set active_hold = null, expires_at = null
        where event_id = p_event_id and seat_id = any (v_old_ids)
          and seat_id <> all (v_target_ids) and active_hold = v_hold.id;
    end if;

    if cardinality(v_target_ids) > 0 then
      v_replacement_id := gen_random_uuid();
      v_expires_at := coalesce(v_hold.expires_at, v_now + make_interval(secs => v_event.hold_seconds));
      insert into sb_hold.holds (
        id, event_id, session_hash, expires_at, items, subtotal_minor, version, currency, idempotency_key, request_hash
      ) values (
        v_replacement_id, p_event_id, p_session_hash, v_expires_at, v_snapshot, v_subtotal::bigint,
        v_event.version, v_event.currency, 'cart/' || v_replacement_id::text, v_request_hash
      ) returning * into v_hold;

      update sb_hold.seats set active_hold = v_hold.id, active_order = null, expires_at = v_hold.expires_at
        where event_id = p_event_id and seat_id = any (v_target_ids);
    else
      v_hold.id := null;
    end if;
  end mutation;

  insert into sb_hold.cart_mutations (session_hash, event_id, idempotency_key, request_hash, result_hold_id, failure)
    values (p_session_hash, p_event_id, p_idempotency_key, v_request_hash, v_hold.id, v_failure);
  if v_failure is not null then return v_failure; end if;
  if v_hold.id is null then return jsonb_build_object('ok', true, 'hold', null); end if;
  return sb_hold.result(v_hold, v_now);
end;
$$;

revoke all on function public.sb_sync_cart(text,text,jsonb,bigint,uuid,text,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.sb_sync_cart(text,text,jsonb,bigint,uuid,text,boolean) to service_role;

-- Cart snapshots can contain fewer seats than checkout permits. Refuse the
-- attempt before creating an order row or making any provider calls.
create or replace function public.sb_checkout_begin(
  p_event_id text, p_session_hash text, p_hold_id uuid, p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_event sb_hold.events%rowtype;
  v_order sb_hold.checkout_orders%rowtype;
  v_hold sb_hold.holds%rowtype;
  v_seat_ids text[];
  v_subtotal numeric;
  v_now timestamptz;
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_hold_id is null
    or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
  then return sb_hold.checkout_error('invalid_request'); end if;

  select * into v_event from sb_hold.events where id = p_event_id for share;
  if not found then return sb_hold.checkout_error('not_found'); end if;
  perform sb_hold.checkout_lock_session(p_event_id, p_session_hash);

  select * into v_order from sb_hold.checkout_orders
    where event_id = p_event_id and session_hash = p_session_hash and idempotency_key = p_idempotency_key
    for update;
  if found then
    if v_order.hold_id <> p_hold_id then return sb_hold.checkout_error('idempotency_key_reused'); end if;
    select * into strict v_hold from sb_hold.holds where id = p_hold_id and session_hash = p_session_hash for update;
    if (v_hold.version, v_hold.currency, v_hold.subtotal_minor, v_hold.items, v_hold.expires_at)
      is distinct from (v_order.version, v_order.currency, v_order.subtotal_minor, v_order.items, v_order.hold_expires_at)
    then return sb_hold.checkout_error('idempotency_key_reused'); end if;
    return sb_hold.checkout_result(sb_hold.checkout_expire(v_order));
  end if;

  if exists (select 1 from sb_hold.checkout_orders
    where hold_id = p_hold_id and event_id = p_event_id and session_hash = p_session_hash)
  then return sb_hold.checkout_error('idempotency_key_reused'); end if;

  -- A new attempt only locks its source seats. Expiring a different group
  -- here would take two sorted seat sets out of global order.
  if exists (select 1 from sb_hold.checkout_orders
    where event_id = p_event_id and session_hash = p_session_hash
      and ((status = 'pending_payment' and expires_at > clock_timestamp())
        or (status in ('creating_checkout', 'checkout_unknown')
          and to_timestamp(requested_expires_at) > clock_timestamp()))
  ) then return sb_hold.checkout_error('active_order_exists'); end if;

  select * into v_hold from sb_hold.holds
    where id = p_hold_id and event_id = p_event_id and session_hash = p_session_hash for update;
  if not found then return sb_hold.checkout_error('not_found'); end if;
  if v_event.status <> 'open' then return sb_hold.checkout_error('event_closed'); end if;
  if (v_event.version, v_event.currency) is distinct from (v_hold.version, v_hold.currency) then
    return sb_hold.checkout_error('catalog_changed');
  end if;

  -- A v2 hold has a ticket type on every item. Copy its JSON wholesale so
  -- paired seats and ticket-type prices cannot drift when the catalog changes.
  if jsonb_array_length(v_hold.items) not between 1 and 10 or exists (
    select 1 from jsonb_array_elements(v_hold.items) as items(item)
    where jsonb_typeof(item->'seatId') is distinct from 'string'
      or item->>'seatId' !~ '^[A-Za-z0-9_-]{1,128}$'
      or jsonb_typeof(item->'ticketTypeId') is distinct from 'string'
      or item->>'ticketTypeId' !~ '^[A-Za-z0-9_-]{1,128}$'
      or jsonb_typeof(item->'priceMinor') is distinct from 'number'
  ) then return sb_hold.checkout_error('invalid_hold_snapshot'); end if;

  select array_agg(distinct item->>'seatId'), sum((item->>'priceMinor')::numeric)
    into v_seat_ids, v_subtotal
    from jsonb_array_elements(v_hold.items) as items(item);
  if cardinality(v_seat_ids) <> jsonb_array_length(v_hold.items)
    or v_subtotal is distinct from v_hold.subtotal_minor::numeric
    or v_subtotal not between 0 and 9007199254740991
    or v_hold.version not between 1 and 9007199254740991
    or exists (select 1 from jsonb_array_elements(v_hold.items) as items(item)
      where (item->>'priceMinor')::numeric % 1 <> 0 or (item->>'priceMinor')::numeric < 0)
  then return sb_hold.checkout_error('invalid_hold_snapshot'); end if;

  perform seat_id from sb_hold.seats
    where event_id = p_event_id and seat_id = any(v_seat_ids) order by seat_id for update;
  v_now := clock_timestamp();
  if v_hold.status <> 'active' or v_hold.expires_at <= v_now then
    return sb_hold.checkout_error('hold_inactive');
  end if;
  if cardinality(v_seat_ids) < v_event.min_seats then
    return sb_hold.checkout_error('below_minimum');
  end if;
  if (select count(*) from sb_hold.seats where event_id = p_event_id and seat_id = any(v_seat_ids)
    and state = 'available' and active_hold = v_hold.id and expires_at = v_hold.expires_at) <> cardinality(v_seat_ids)
  then return sb_hold.checkout_error('seat_unavailable'); end if;

  insert into sb_hold.checkout_orders (event_id, hold_id, session_hash, idempotency_key, status,
    hold_expires_at, version, currency, subtotal_minor, items, first_attempt_at, requested_expires_at)
  values (v_hold.event_id, v_hold.id, v_hold.session_hash, p_idempotency_key, 'creating_checkout',
    v_hold.expires_at, v_hold.version, v_hold.currency, v_hold.subtotal_minor, v_hold.items,
    v_now, floor(extract(epoch from v_now))::bigint + 1860)
  returning * into v_order;
  return sb_hold.checkout_result(v_order);
end;
$$;

commit;
