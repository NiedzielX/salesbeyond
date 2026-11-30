-- C4b sandbox checkout. Provider calls run outside these transactions.
begin;

create table sb_hold.checkout_orders (
  id uuid primary key default gen_random_uuid(),
  event_id text collate "C" not null,
  hold_id uuid not null unique,
  session_hash text collate "C" not null check (session_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key text collate "C" not null check (idempotency_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  status text not null check (status in (
    'creating_checkout', 'checkout_unknown', 'pending_payment', 'paid',
    'failed', 'cancelled', 'expired', 'review_required'
  )),
  hold_expires_at timestamptz not null,
  version bigint not null check (version between 1 and 9007199254740991),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor between 0 and 9007199254740991),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 10),
  first_attempt_at timestamptz not null,
  requested_expires_at bigint not null,
  provider_reference text collate "C" unique check (provider_reference ~ '^cs_test_[A-Za-z0-9]{1,200}$'),
  checkout_url text check (length(checkout_url) <= 2048 and checkout_url ~ '^https://checkout[.]stripe[.]com/[^[:space:][:cntrl:]]+$'),
  expires_at timestamptz,
  error_code text check (error_code ~ '^[a-z0-9_]{1,100}$'),
  foreign key (event_id, hold_id) references sb_hold.holds (event_id, id),
  unique (event_id, id),
  unique (session_hash, event_id, idempotency_key),
  check ((provider_reference is null) = (checkout_url is null)
    and (provider_reference is null) = (expires_at is null)),
  check (status not in ('pending_payment', 'paid', 'cancelled', 'expired') or provider_reference is not null)
);

create index checkout_orders_current_idx
  on sb_hold.checkout_orders (session_hash, event_id, first_attempt_at desc, id desc);

create table sb_hold.checkout_webhook_inbox (
  provider_event_id text collate "C" primary key check (provider_event_id ~ '^evt_[A-Za-z0-9]{1,200}$'),
  order_id uuid not null references sb_hold.checkout_orders (id),
  provider_reference text collate "C" not null check (provider_reference ~ '^cs_test_[A-Za-z0-9]{1,200}$'),
  kind text not null check (kind in ('paid', 'failed')),
  amount_minor bigint check (amount_minor between 0 and 9007199254740991),
  currency text check (currency ~ '^[A-Z]{3}$'),
  received_at timestamptz not null default clock_timestamp(),
  disposition text not null check (disposition in ('deferred', 'applied', 'ignored', 'foreign')),
  check ((kind = 'paid' and amount_minor is not null and currency is not null)
    or (kind = 'failed' and amount_minor is null and currency is null))
);

create index checkout_webhook_inbox_order_idx
  on sb_hold.checkout_webhook_inbox (order_id, received_at, provider_event_id);

alter table sb_hold.checkout_orders enable row level security;
alter table sb_hold.checkout_webhook_inbox enable row level security;
revoke all on sb_hold.checkout_orders, sb_hold.checkout_webhook_inbox
  from public, anon, authenticated, service_role;

-- Preserve the common deadline used by legacy inventory and quote RPCs.
alter table sb_hold.seats
  drop constraint seats_check,
  add column active_order uuid,
  add constraint seats_active_order_fk
    foreign key (event_id, active_order) references sb_hold.checkout_orders (event_id, id),
  add constraint seats_single_claim_check check (
    num_nonnulls(active_hold, active_order) = case when expires_at is null then 0 else 1 end
  ),
  add constraint seats_order_claim_available_check check (active_order is null or state = 'available');

create index seats_active_order_fk_idx
  on sb_hold.seats (event_id, active_order, seat_id) where active_order is not null;

create function sb_hold.checkout_error(p_code text)
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object('ok', false, 'code', p_code);
$$;

create function sb_hold.checkout_result(p_order sb_hold.checkout_orders)
returns jsonb language sql stable set search_path = pg_catalog set timezone = 'UTC' as $$
  select jsonb_build_object('ok', true, 'order', case when p_order.id is not null then
    jsonb_build_object(
      'id', p_order.id, 'holdId', p_order.hold_id, 'eventId', p_order.event_id,
      'status', p_order.status, 'currency', p_order.currency,
      'subtotalMinor', p_order.subtotal_minor, 'items', p_order.items,
      'version', p_order.version, 'holdExpiresAt', p_order.hold_expires_at,
      'expiresAt', p_order.expires_at,
      'checkoutUrl', case when p_order.status = 'pending_payment' then p_order.checkout_url end,
      'providerReference', p_order.provider_reference, 'firstAttemptAt', p_order.first_attempt_at,
      'requestedExpiresAt', p_order.requested_expires_at
    ) end);
$$;

create function sb_hold.checkout_lock_session(p_event_id text, p_session_hash text)
returns void language sql set search_path = pg_catalog as $$
  select pg_advisory_xact_lock(hashtextextended(
    'sb_hold:' || jsonb_build_array(p_session_hash, p_event_id)::text, 0
  ));
$$;

-- The initial lookup uses immutable routing fields. Re-read under the lock
-- after locking the event and session. A null session is for verified webhooks.
create function sb_hold.checkout_lock_order(p_order_id uuid, p_session_hash text)
returns sb_hold.checkout_orders language plpgsql set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
begin
  select * into v_order from sb_hold.checkout_orders
    where id = p_order_id and (p_session_hash is null or session_hash = p_session_hash);
  if not found then return null; end if;

  perform id from sb_hold.events where id = v_order.event_id for share;
  perform sb_hold.checkout_lock_session(v_order.event_id, v_order.session_hash);
  select * into v_order from sb_hold.checkout_orders
    where id = p_order_id and (p_session_hash is null or session_hash = p_session_hash)
    for update;
  return v_order;
end;
$$;

create function sb_hold.checkout_lock_claims(p_order sb_hold.checkout_orders)
returns void language sql set search_path = pg_catalog as $$
  select null::void from sb_hold.seats
    where event_id = p_order.event_id and active_order = p_order.id
    order by seat_id for update;
$$;

-- Caller locks the order and its surviving claims before any transition here.
create function sb_hold.checkout_finish(p_order sb_hold.checkout_orders, p_status text, p_code text)
returns sb_hold.checkout_orders language plpgsql set search_path = pg_catalog as $$
begin
  update sb_hold.seats
    set active_order = null, expires_at = null,
      state = case when p_status = 'paid' then 'sold' else state end
    where event_id = p_order.event_id and active_order = p_order.id;
  update sb_hold.checkout_orders set status = p_status, error_code = p_code
    where id = p_order.id returning * into p_order;
  return p_order;
end;
$$;

create function sb_hold.checkout_expire(p_order sb_hold.checkout_orders)
returns sb_hold.checkout_orders language plpgsql set search_path = pg_catalog as $$
begin
  if p_order.status = 'pending_payment' and p_order.expires_at <= clock_timestamp() then
    perform sb_hold.checkout_lock_claims(p_order);
    return sb_hold.checkout_finish(p_order, 'expired', null);
  end if;
  if p_order.status in ('creating_checkout', 'checkout_unknown')
    and to_timestamp(p_order.requested_expires_at) <= clock_timestamp()
  then
    return sb_hold.checkout_finish(p_order, 'review_required', 'checkout_deadline_elapsed');
  end if;
  return p_order;
end;
$$;

-- Used by both the webhook RPC and attachment after replaying deferred events.
-- The webhook timestamp is not a payment decision clock.
create function sb_hold.checkout_payment(p_order sb_hold.checkout_orders, p_event sb_hold.checkout_webhook_inbox)
returns sb_hold.checkout_orders language plpgsql set search_path = pg_catalog as $$
declare
  v_claims_match boolean;
  v_now timestamptz;
begin
  if p_order.status in ('paid', 'review_required') then return p_order; end if;

  if p_order.status <> 'pending_payment' then
    if p_event.kind = 'paid' then
      return sb_hold.checkout_finish(p_order, 'review_required', 'payment_without_reservation');
    end if;
    return p_order;
  end if;

  perform sb_hold.checkout_lock_claims(p_order);
  v_now := clock_timestamp();
  if p_event.kind = 'failed' then
    return sb_hold.checkout_finish(p_order, case when p_order.expires_at <= v_now then 'expired' else 'failed' end, null);
  end if;

  select count(*) = jsonb_array_length(p_order.items) and coalesce(bool_and(
    state = 'available' and expires_at = p_order.expires_at and seat_id in (
      select value->>'seatId' from jsonb_array_elements(p_order.items)
    )
  ), false)
    into v_claims_match from sb_hold.seats
    where event_id = p_order.event_id and active_order = p_order.id;
  if (p_event.amount_minor, p_event.currency) is distinct from (p_order.subtotal_minor, p_order.currency) then
    return sb_hold.checkout_finish(p_order, 'review_required', 'payment_snapshot_mismatch');
  end if;
  if p_order.expires_at <= v_now or not v_claims_match then
    return sb_hold.checkout_finish(p_order, 'review_required', 'payment_without_reservation');
  end if;
  return sb_hold.checkout_finish(p_order, 'paid', null);
end;
$$;

create function public.sb_checkout_begin(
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

create function public.sb_checkout_attach(
  p_order_id uuid, p_session_hash text, p_provider_reference text, p_checkout_url text, p_expires_at bigint
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
  v_hold sb_hold.holds%rowtype;
  v_event sb_hold.events%rowtype;
  v_payment sb_hold.checkout_webhook_inbox%rowtype;
  v_seat_ids text[];
  v_prior_status text;
  v_deadline timestamptz;
  v_now timestamptz;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_provider_reference is null or p_provider_reference !~ '^cs_test_[A-Za-z0-9]{1,200}$'
    or p_checkout_url is null or length(p_checkout_url) > 2048
    or p_checkout_url !~ '^https://checkout[.]stripe[.]com/[^[:space:][:cntrl:]]+$'
    or p_expires_at is null
  then return sb_hold.checkout_error('invalid_request'); end if;

  v_order := sb_hold.checkout_lock_order(p_order_id, p_session_hash);
  if v_order.id is null then return sb_hold.checkout_error('not_found'); end if;
  if v_order.provider_reference is not null then
    if (v_order.provider_reference, v_order.checkout_url, extract(epoch from v_order.expires_at)::bigint)
      is distinct from (p_provider_reference, p_checkout_url, p_expires_at)
    then return sb_hold.checkout_error('provider_mismatch'); end if;
    return sb_hold.checkout_result(sb_hold.checkout_expire(v_order));
  end if;

  v_order := sb_hold.checkout_expire(v_order);
  if v_order.status not in ('creating_checkout', 'checkout_unknown') then
    return sb_hold.checkout_error('checkout_closed');
  end if;
  if p_expires_at not between v_order.requested_expires_at - 60 and v_order.requested_expires_at then
    return sb_hold.checkout_error('invalid_provider_expiry');
  end if;
  v_deadline := to_timestamp(p_expires_at);
  select * into strict v_event from sb_hold.events where id = v_order.event_id;
  if v_event.status <> 'open' then return sb_hold.checkout_error('event_closed'); end if;
  select * into strict v_hold from sb_hold.holds where id = v_order.hold_id for update;
  if (v_event.version, v_event.currency) is distinct from (v_order.version, v_order.currency)
    or (v_hold.event_id, v_hold.session_hash, v_hold.version, v_hold.currency, v_hold.subtotal_minor, v_hold.items, v_hold.expires_at)
      is distinct from (v_order.event_id, v_order.session_hash, v_order.version, v_order.currency,
        v_order.subtotal_minor, v_order.items, v_order.hold_expires_at)
  then return sb_hold.checkout_error('catalog_changed'); end if;

  select array_agg(value->>'seatId') into v_seat_ids from jsonb_array_elements(v_order.items);
  perform seat_id from sb_hold.seats
    where event_id = v_order.event_id and seat_id = any(v_seat_ids) order by seat_id for update;
  v_now := clock_timestamp();
  if v_deadline <= v_now then return sb_hold.checkout_error('invalid_provider_expiry'); end if;
  if v_hold.status <> 'active' or v_hold.expires_at <= v_now then
    return sb_hold.checkout_error('hold_inactive');
  end if;
  if (select count(*) from sb_hold.seats where event_id = v_order.event_id and seat_id = any(v_seat_ids)
    and state = 'available' and active_hold = v_hold.id and expires_at = v_hold.expires_at) <> cardinality(v_seat_ids)
  then return sb_hold.checkout_error('reservation_conflict'); end if;

  -- The unique constraint also rejects concurrent reuse in another session.
  begin
    update sb_hold.checkout_orders set provider_reference = p_provider_reference,
      checkout_url = p_checkout_url, expires_at = v_deadline, status = 'pending_payment', error_code = null
      where id = v_order.id returning * into v_order;
  exception when unique_violation then
    return sb_hold.checkout_error('provider_mismatch');
  end;

  update sb_hold.seats set active_hold = null, active_order = v_order.id, expires_at = v_deadline
    where event_id = v_order.event_id and seat_id = any(v_seat_ids);
  update sb_hold.holds set status = 'released' where id = v_hold.id;

  for v_payment in select * from sb_hold.checkout_webhook_inbox
    where order_id = v_order.id and disposition = 'deferred' order by received_at, provider_event_id
  loop
    if v_payment.provider_reference <> v_order.provider_reference then
      update sb_hold.checkout_webhook_inbox set disposition = 'foreign'
        where provider_event_id = v_payment.provider_event_id;
    else
      v_prior_status := v_order.status;
      v_order := sb_hold.checkout_payment(v_order, v_payment);
      update sb_hold.checkout_webhook_inbox
        set disposition = case when v_order.status <> v_prior_status then 'applied' else 'ignored' end
        where provider_event_id = v_payment.provider_event_id;
    end if;
  end loop;

  return sb_hold.checkout_result(v_order);
end;
$$;

create function public.sb_checkout_get(p_order_id uuid, p_session_hash text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' then
    return sb_hold.checkout_error('not_found');
  end if;
  v_order := sb_hold.checkout_lock_order(p_order_id, p_session_hash);
  if v_order.id is null then return sb_hold.checkout_error('not_found'); end if;
  return sb_hold.checkout_result(sb_hold.checkout_expire(v_order));
end;
$$;

create function public.sb_checkout_current(p_event_id text, p_session_hash text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
  then return sb_hold.checkout_error('invalid_request'); end if;
  perform id from sb_hold.events where id = p_event_id for share;
  if not found then return sb_hold.checkout_result(null); end if;
  perform sb_hold.checkout_lock_session(p_event_id, p_session_hash);

  select * into v_order from sb_hold.checkout_orders
    where event_id = p_event_id and session_hash = p_session_hash
    order by first_attempt_at desc, id desc
    limit 1 for update;
  return sb_hold.checkout_result(sb_hold.checkout_expire(v_order));
end;
$$;

create function public.sb_checkout_fail(p_order_id uuid, p_session_hash text, p_status text, p_error_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_status is null or p_status not in ('checkout_unknown', 'failed', 'review_required')
    or p_error_code is null or p_error_code !~ '^[a-z0-9_]{1,100}$'
  then return sb_hold.checkout_error('invalid_request'); end if;
  v_order := sb_hold.checkout_lock_order(p_order_id, p_session_hash);
  if v_order.id is null then return sb_hold.checkout_error('not_found'); end if;
  if v_order.provider_reference is not null then return sb_hold.checkout_result(v_order); end if;

  if v_order.status in ('creating_checkout', 'checkout_unknown') then
    v_order := sb_hold.checkout_expire(v_order);
    if v_order.status = 'review_required'
      or (p_status, p_error_code) = ('failed', 'checkout_attach_rejected')
    then return sb_hold.checkout_result(v_order); end if;
    if p_status = 'failed' and exists (select 1 from sb_hold.checkout_webhook_inbox
      where order_id = v_order.id and kind = 'paid' and disposition = 'deferred')
    then
      p_status := 'review_required';
      p_error_code := 'payment_without_reservation';
    end if;
  -- The service finalizes this specific fence only after verifying that its
  -- provider session is expired and unpaid. Webhooks may race that check.
  elsif v_order.status <> 'review_required'
    or v_order.error_code is distinct from 'checkout_compensation_pending'
    or (p_status, p_error_code) <> ('failed', 'checkout_attach_rejected')
    or exists (select 1 from sb_hold.checkout_webhook_inbox where order_id = v_order.id and kind = 'paid')
  then
    return sb_hold.checkout_result(v_order);
  end if;
  update sb_hold.checkout_orders set status = p_status, error_code = p_error_code
    where id = v_order.id returning * into v_order;
  return sb_hold.checkout_result(v_order);
end;
$$;

-- The service calls this only after verifying the known provider Session.
create function public.sb_checkout_close(p_order_id uuid, p_session_hash text, p_provider_reference text, p_status text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_provider_reference is null or p_provider_reference !~ '^cs_test_[A-Za-z0-9]{1,200}$'
    or p_status is null or p_status not in ('cancelled', 'expired', 'failed')
  then return sb_hold.checkout_error('invalid_request'); end if;
  v_order := sb_hold.checkout_lock_order(p_order_id, p_session_hash);
  if v_order.id is null then return sb_hold.checkout_error('not_found'); end if;
  if v_order.provider_reference is distinct from p_provider_reference then
    return sb_hold.checkout_error('provider_mismatch');
  end if;
  if v_order.status = 'pending_payment' then
    perform sb_hold.checkout_lock_claims(v_order);
    v_order := sb_hold.checkout_finish(v_order,
      case when v_order.expires_at <= clock_timestamp() then 'expired' else p_status end, null);
  end if;
  return sb_hold.checkout_result(v_order);
end;
$$;

create function public.sb_checkout_apply(
  p_provider_event_id text, p_provider_reference text, p_order_id uuid,
  p_kind text, p_amount_minor bigint, p_currency text
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_order sb_hold.checkout_orders%rowtype;
  v_event sb_hold.checkout_webhook_inbox%rowtype;
  v_disposition text;
  v_prior_status text;
begin
  if p_provider_event_id is null or p_provider_event_id !~ '^evt_[A-Za-z0-9]{1,200}$'
    or p_provider_reference is null or p_provider_reference !~ '^cs_test_[A-Za-z0-9]{1,200}$'
    or p_kind is null or p_kind not in ('paid', 'failed')
    or (p_kind = 'paid' and (p_amount_minor is null or p_amount_minor not between 0 and 9007199254740991
      or p_currency is null or p_currency !~ '^[A-Z]{3}$'))
    or (p_kind = 'failed' and (p_amount_minor is not null or p_currency is not null))
  then return sb_hold.checkout_error('invalid_request'); end if;

  v_order := sb_hold.checkout_lock_order(p_order_id, null);
  if v_order.id is null then return sb_hold.checkout_error('not_found'); end if;
  if (v_order.provider_reference is not null and v_order.provider_reference <> p_provider_reference)
    or exists (select 1 from sb_hold.checkout_orders where provider_reference = p_provider_reference and id <> p_order_id)
  then return sb_hold.checkout_error('provider_mismatch'); end if;

  v_disposition := case when v_order.provider_reference is null
    and v_order.status in ('creating_checkout', 'checkout_unknown')
    and to_timestamp(v_order.requested_expires_at) > clock_timestamp()
    then 'deferred' else 'ignored' end;

  insert into sb_hold.checkout_webhook_inbox (
    provider_event_id, order_id, provider_reference, kind, amount_minor, currency, disposition
  ) values (p_provider_event_id, p_order_id, p_provider_reference, p_kind, p_amount_minor, p_currency, v_disposition)
  on conflict (provider_event_id) do nothing returning * into v_event;
  if not found then
    select * into strict v_event from sb_hold.checkout_webhook_inbox where provider_event_id = p_provider_event_id;
    if (v_event.order_id, v_event.provider_reference, v_event.kind, v_event.amount_minor, v_event.currency)
      is distinct from (p_order_id, p_provider_reference, p_kind, p_amount_minor, p_currency)
    then return sb_hold.checkout_error('event_id_reused'); end if;
    return sb_hold.checkout_result(v_order) || jsonb_build_object('disposition', 'duplicate');
  end if;

  if v_disposition <> 'deferred' then
    v_order := sb_hold.checkout_expire(v_order);
    v_prior_status := v_order.status;
    v_order := sb_hold.checkout_payment(v_order, v_event);
    if v_order.status <> v_prior_status then
      v_disposition := 'applied';
      update sb_hold.checkout_webhook_inbox set disposition = v_disposition
        where provider_event_id = p_provider_event_id;
    end if;
  end if;
  return sb_hold.checkout_result(v_order) || jsonb_build_object('disposition', v_disposition);
end;
$$;

revoke all on function
  sb_hold.checkout_error(text), sb_hold.checkout_result(sb_hold.checkout_orders),
  sb_hold.checkout_lock_session(text,text), sb_hold.checkout_lock_order(uuid,text),
  sb_hold.checkout_lock_claims(sb_hold.checkout_orders), sb_hold.checkout_finish(sb_hold.checkout_orders,text,text),
  sb_hold.checkout_expire(sb_hold.checkout_orders),
  sb_hold.checkout_payment(sb_hold.checkout_orders,sb_hold.checkout_webhook_inbox)
from public, anon, authenticated, service_role;

revoke all on function
  public.sb_checkout_begin(text,text,uuid,text), public.sb_checkout_attach(uuid,text,text,text,bigint),
  public.sb_checkout_get(uuid,text), public.sb_checkout_current(text,text),
  public.sb_checkout_fail(uuid,text,text,text), public.sb_checkout_close(uuid,text,text,text),
  public.sb_checkout_apply(text,text,uuid,text,bigint,text)
from public, anon, authenticated, service_role;
grant execute on function
  public.sb_checkout_begin(text,text,uuid,text), public.sb_checkout_attach(uuid,text,text,text,bigint),
  public.sb_checkout_get(uuid,text), public.sb_checkout_current(text,text),
  public.sb_checkout_fail(uuid,text,text,text), public.sb_checkout_close(uuid,text,text,text),
  public.sb_checkout_apply(text,text,uuid,text,bigint,text)
to service_role;

-- Existing writers retain their signatures and grants. Lock the event before
-- entering the shared session gate. A validated free seat may still point to
-- an expired order, so both hold-create variants clear that pointer atomically.
create or replace function public.sb_create_hold(
  p_event_id text, p_session_hash text, p_seat_ids text[], p_expected_version bigint,
  p_idempotency_key text, p_avoid_single boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_event sb_hold.events%rowtype;
  v_hold sb_hold.holds%rowtype;
  v_seat_ids text[];
  v_run_ids text[];
  v_failed_ids text[];
  v_request_hash bytea;
  v_items jsonb;
  v_subtotal bigint;
  v_now timestamptz;
begin
  if p_event_id is null or p_event_id !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_expected_version is null or p_expected_version < 1
    or p_idempotency_key is null or p_idempotency_key !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$'
    or p_avoid_single is null
    or array_ndims(p_seat_ids) is distinct from 1
    or cardinality(p_seat_ids) not between 1 and 100
  then
    return jsonb_build_object('ok', false, 'code', 'invalid_request');
  end if;

  if exists (
    select 1 from unnest(p_seat_ids) as ids(seat_id)
    where seat_id is null or seat_id !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$'
  ) then
    return jsonb_build_object('ok', false, 'code', 'invalid_request');
  end if;

  select array_agg(distinct seat_id collate "C" order by seat_id collate "C")
    into v_seat_ids
    from unnest(p_seat_ids) as ids(seat_id);
  if cardinality(v_seat_ids) <> cardinality(p_seat_ids) then
    return jsonb_build_object('ok', false, 'code', 'invalid_request');
  end if;

  v_request_hash := sha256(convert_to(
    jsonb_build_array(p_event_id, p_expected_version, p_avoid_single, v_seat_ids)::text, 'UTF8'
  ));

  select * into v_event from sb_hold.events where id = p_event_id for share;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  -- Serialize the whole session/event pair for both idempotency and the live hold limit.
  perform sb_hold.checkout_lock_session(p_event_id, p_session_hash);

  select * into v_hold from sb_hold.holds
    where event_id = p_event_id and session_hash = p_session_hash and idempotency_key = p_idempotency_key;
  if found then
    if v_hold.request_hash <> v_request_hash then
      return jsonb_build_object('ok', false, 'code', 'idempotency_key_reused');
    end if;
    return sb_hold.result(v_hold, clock_timestamp()) || jsonb_build_object('replayed', true);
  end if;

  if v_event.status <> 'open' then
    return jsonb_build_object('ok', false, 'code', 'event_closed');
  end if;
  if v_event.version <> p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'catalog_changed');
  end if;
  if cardinality(v_seat_ids) > v_event.max_seats then
    return jsonb_build_object('ok', false, 'code', 'seat_limit');
  end if;

  select * into v_hold from sb_hold.holds
    where event_id = p_event_id and session_hash = p_session_hash
      and status = 'active' and expires_at > clock_timestamp()
    limit 1;
  if found then
    return jsonb_build_object('ok', false, 'code', 'active_hold_exists', 'holdId', v_hold.id);
  end if;

  v_run_ids := array[]::text[];
  if v_event.prevent_single or p_avoid_single then
    select array(select distinct run_id from sb_hold.seats
      where event_id = p_event_id and seat_id = any (v_seat_ids))
      into v_run_ids;
  end if;

  -- Create and release lock seats in the same global order. Expired pointers
  -- are overwritten only after validation, without locking their old holds.
  perform seat_id from sb_hold.seats
    where event_id = p_event_id and (seat_id = any (v_seat_ids) or run_id = any (v_run_ids))
    order by seat_id for update;
  v_now := clock_timestamp();

  select array_agg(ids.seat_id order by ids.seat_id collate "C") into v_failed_ids
    from unnest(v_seat_ids) as ids(seat_id)
    left join sb_hold.seats as s on s.event_id = p_event_id and s.seat_id = ids.seat_id
    where s.seat_id is null or s.state <> 'available';
  if v_failed_ids is not null then
    return jsonb_build_object('ok', false, 'code', 'unavailable', 'seatIds', v_failed_ids);
  end if;

  select array_agg(seat_id order by seat_id) into v_failed_ids from sb_hold.seats
    where event_id = p_event_id and seat_id = any (v_seat_ids) and expires_at > v_now;
  if v_failed_ids is not null then
    return jsonb_build_object('ok', false, 'code', 'held', 'seatIds', v_failed_ids);
  end if;

  if cardinality(v_run_ids) > 0 then
    with availability as (
      select seat_id, run_id, run_order::bigint as position,
        state = 'available' and (expires_at is null or expires_at <= v_now) as free_before,
        seat_id <> all (v_seat_ids) as remaining
      from sb_hold.seats where event_id = p_event_id and run_id = any (v_run_ids)
    ), adjacency as (
      select seat_id, position, free_before and remaining as free_after,
        lag(case when free_before then position end) over physical_run as previous_before,
        lead(case when free_before then position end) over physical_run as next_before,
        lag(case when free_before and remaining then position end) over physical_run as previous_after,
        lead(case when free_before and remaining then position end) over physical_run as next_after
      from availability
      window physical_run as (partition by run_id order by position)
    )
    select array_agg(seat_id order by seat_id) into v_failed_ids from adjacency
      where free_after
        and (previous_before = position - 1 or next_before = position + 1)
        and previous_after is distinct from position - 1
        and next_after is distinct from position + 1;
    if v_failed_ids is not null then
      return jsonb_build_object('ok', false, 'code', 'single_seat_gap', 'seatIds', v_failed_ids);
    end if;
  end if;

  select jsonb_agg(jsonb_build_object('seatId', seat_id, 'priceMinor', price_minor) order by seat_id),
    sum(price_minor)
    into v_items, v_subtotal from sb_hold.seats
    where event_id = p_event_id and seat_id = any (v_seat_ids);

  insert into sb_hold.holds
    (event_id, session_hash, expires_at, items, subtotal_minor, version, currency, idempotency_key, request_hash)
    values (p_event_id, p_session_hash, v_now + make_interval(secs => v_event.hold_seconds),
      v_items, v_subtotal, v_event.version, v_event.currency, p_idempotency_key, v_request_hash)
    returning * into v_hold;

  update sb_hold.seats set active_hold = v_hold.id, active_order = null, expires_at = v_hold.expires_at
    where event_id = p_event_id and seat_id = any (v_seat_ids);

  return sb_hold.result(v_hold, v_now);
end;
$$;

create or replace function public.sb_create_hold_v2(
  p_event_id text, p_session_hash text, p_quote_token uuid, p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_event sb_hold.events%rowtype;
  v_quote sb_hold.quotes%rowtype;
  v_hold sb_hold.holds%rowtype;
  v_seat_ids text[];
  v_error jsonb;
  v_snapshot record;
  v_now timestamptz;
  v_request_hash bytea;
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or p_quote_token is null or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
  then
    return jsonb_build_object('ok', false, 'code', 'invalid_request');
  end if;

  select * into v_event from sb_hold.events where id = p_event_id for share;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  -- Coordinate the active-hold limit and idempotency key with v1 and other tokens.
  perform sb_hold.checkout_lock_session(p_event_id, p_session_hash);
  select * into v_quote from sb_hold.quotes
    where id = p_quote_token and event_id = p_event_id and session_hash = p_session_hash for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if v_quote.consumed_hold_id is not null then
    if v_quote.consumed_idempotency_key <> p_idempotency_key then
      return jsonb_build_object('ok', false, 'code', 'quote_consumed');
    end if;
    select * into strict v_hold from sb_hold.holds where id = v_quote.consumed_hold_id;
    return sb_hold.result(v_hold, clock_timestamp()) || jsonb_build_object('replayed', true);
  end if;
  if v_quote.expires_at <= clock_timestamp() then
    return jsonb_build_object('ok', false, 'code', 'quote_expired');
  end if;

  if exists (select 1 from sb_hold.holds
    where event_id = p_event_id and session_hash = p_session_hash and idempotency_key = p_idempotency_key)
  then
    return jsonb_build_object('ok', false, 'code', 'idempotency_key_reused');
  end if;

  if v_event.status <> 'open' then
    return jsonb_build_object('ok', false, 'code', 'event_closed');
  end if;
  if (v_event.version, v_event.currency) is distinct from (v_quote.version, v_quote.currency) then
    return jsonb_build_object('ok', false, 'code', 'catalog_changed');
  end if;
  select array_agg(value->>'seatId') into v_seat_ids from jsonb_array_elements(v_quote.items);
  v_error := sb_hold.quote_policy(v_event, cardinality(v_seat_ids));
  if v_error is not null then
    return v_error;
  end if;

  select * into v_hold from sb_hold.holds where event_id = p_event_id and session_hash = p_session_hash
    and status = 'active' and expires_at > clock_timestamp()
    limit 1;
  if found then
    return jsonb_build_object('ok', false, 'code', 'active_hold_exists', 'holdId', v_hold.id);
  end if;

  v_error := sb_hold.lock_quote_seats(p_event_id, v_seat_ids, v_event.prevent_single or v_quote.avoid_single);
  if v_error is not null then
    return v_error;
  end if;
  select * into v_snapshot from sb_hold.quote_snapshot(v_event, p_session_hash, v_quote.items, v_quote.avoid_single);
  if not found or (v_snapshot.request_hash, v_snapshot.items, v_snapshot.subtotal_minor)
    is distinct from (v_quote.request_hash, v_quote.items, v_quote.subtotal_minor::numeric)
  then
    return jsonb_build_object('ok', false, 'code', 'catalog_changed');
  end if;

  v_now := clock_timestamp();
  if v_quote.expires_at <= v_now then
    return jsonb_build_object('ok', false, 'code', 'quote_expired');
  end if;

  v_request_hash := sha256(convert_to(jsonb_build_array(p_quote_token, encode(v_quote.request_hash, 'hex'))::text, 'UTF8'));
  insert into sb_hold.holds
    (event_id, session_hash, expires_at, items, subtotal_minor, version, currency, idempotency_key, request_hash)
    values (p_event_id, p_session_hash, v_now + make_interval(secs => v_event.hold_seconds),
      v_quote.items, v_quote.subtotal_minor, v_quote.version, v_quote.currency, p_idempotency_key, v_request_hash)
    returning * into v_hold;

  update sb_hold.seats set active_hold = v_hold.id, active_order = null, expires_at = v_hold.expires_at
    where event_id = p_event_id and seat_id = any (v_seat_ids);
  update sb_hold.quotes set consumed_hold_id = v_hold.id, consumed_idempotency_key = p_idempotency_key
    where id = v_quote.id;

  return sb_hold.result(v_hold, v_now);
end;
$$;

create or replace function public.sb_release_hold(p_hold_id uuid, p_session_hash text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_hold sb_hold.holds%rowtype;
  v_seat_ids text[];
  v_now timestamptz;
begin
  select * into v_hold from sb_hold.holds where id = p_hold_id and session_hash = p_session_hash;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  perform id from sb_hold.events where id = v_hold.event_id for share;
  perform sb_hold.checkout_lock_session(v_hold.event_id, v_hold.session_hash);
  select * into v_hold from sb_hold.holds
    where id = p_hold_id and session_hash = p_session_hash for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if v_hold.status = 'released' then
    return sb_hold.result(v_hold, clock_timestamp());
  end if;

  select array_agg(item->>'seatId') into v_seat_ids from jsonb_array_elements(v_hold.items) as items(item);
  perform seat_id from sb_hold.seats
    where event_id = v_hold.event_id and seat_id = any (v_seat_ids) and active_hold = p_hold_id
    order by seat_id for update;

  v_now := clock_timestamp();
  if v_hold.status = 'active' then
    if v_hold.expires_at > v_now then
      update sb_hold.holds set status = 'released' where id = p_hold_id returning * into v_hold;
    end if;
    update sb_hold.seats set active_hold = null, expires_at = null
      where event_id = v_hold.event_id and seat_id = any (v_seat_ids) and active_hold = p_hold_id;
  end if;
  return sb_hold.result(v_hold, v_now);
end;
$$;

commit;
