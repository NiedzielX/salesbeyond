-- C4d reads the existing snapshots without reconciling payment or reservation state.
begin;

create function sb_hold.buyer_orders_list(
  p_event_id text, p_session_hash text, p_before_at timestamptz, p_before_id uuid
)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
    or (p_before_at is null) <> (p_before_id is null)
    or not isfinite(p_before_at)
  then return jsonb_build_object('ok', false, 'code', 'invalid_request'); end if;

  return (
    select jsonb_build_object('ok', true, 'orders', coalesce(jsonb_agg(
      jsonb_build_object(
        'id', id, 'eventId', event_id, 'status', status,
        'createdAt', to_char(first_attempt_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'currency', currency, 'subtotalMinor', subtotal_minor, 'itemCount', item_count
      ) order by first_attempt_at desc, id desc
    ), '[]'::jsonb))
    from (
      select id, event_id, status, first_attempt_at, currency, subtotal_minor, jsonb_array_length(items) as item_count
      from sb_hold.checkout_orders
      where session_hash = p_session_hash and event_id = p_event_id
        and (first_attempt_at, id) < (
          coalesce(p_before_at, 'infinity'::timestamptz),
          coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)
        )
      order by first_attempt_at desc, id desc
      limit 6
    ) as page
  );
end;
$$;

create function sb_hold.buyer_orders_get(p_event_id text, p_session_hash text, p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,80}$'
    or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' or p_order_id is null
  then return jsonb_build_object('ok', false, 'code', 'invalid_request'); end if;

  return jsonb_build_object('ok', true, 'order', (
    select jsonb_build_object(
      'id', id, 'eventId', event_id, 'status', status,
      'currency', currency, 'subtotalMinor', subtotal_minor, 'items', (
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'seatId', case when jsonb_typeof(item -> 'seatId') = 'string' then item -> 'seatId' end,
          'ticketTypeId', case when jsonb_typeof(item -> 'ticketTypeId') = 'string' then item -> 'ticketTypeId' end,
          'priceMinor', case when jsonb_typeof(item -> 'priceMinor') = 'number' then item -> 'priceMinor' end,
          'kind', case when item ->> 'kind' in ('seat', 'wheelchair_bay', 'companion_seat') then item -> 'kind' end,
          'pairId', case when jsonb_typeof(item -> 'pairId') = 'string' then item -> 'pairId' end,
          'pairedSeatId', case when jsonb_typeof(item -> 'pairedSeatId') = 'string' then item -> 'pairedSeatId' end
        )) order by position)
        from jsonb_array_elements(items) with ordinality as snapshot(item, position)
      )
    )
    from sb_hold.checkout_orders
    where session_hash = p_session_hash and event_id = p_event_id and id = p_order_id
  ));
end;
$$;

-- SQL-standard bodies bind the private functions by OID at creation. The service
-- role needs EXECUTE on these functions and no USAGE or table access in sb_hold.
create function public.sb_buyer_orders_list(
  p_event_id text, p_session_hash text, p_before_at timestamptz, p_before_id uuid
)
returns jsonb language sql stable security invoker set search_path = pg_catalog
begin atomic
  select sb_hold.buyer_orders_list(p_event_id, p_session_hash, p_before_at, p_before_id);
end;

create function public.sb_buyer_orders_get(p_event_id text, p_session_hash text, p_order_id uuid)
returns jsonb language sql stable security invoker set search_path = pg_catalog
begin atomic
  select sb_hold.buyer_orders_get(p_event_id, p_session_hash, p_order_id);
end;

revoke all on function
  sb_hold.buyer_orders_list(text,text,timestamptz,uuid), sb_hold.buyer_orders_get(text,text,uuid),
  public.sb_buyer_orders_list(text,text,timestamptz,uuid), public.sb_buyer_orders_get(text,text,uuid)
from public, anon, authenticated, service_role;
grant execute on function
  sb_hold.buyer_orders_list(text,text,timestamptz,uuid), sb_hold.buyer_orders_get(text,text,uuid),
  public.sb_buyer_orders_list(text,text,timestamptz,uuid), public.sb_buyer_orders_get(text,text,uuid)
to service_role;

commit;
