-- Behavior and privileges against synthetic private inventory. Roll back all fixtures.
begin;

insert into sb_hold.events(id,status,version,min_seats,max_seats,companion_policy)
values ('cart-test','open',7,2,3,'requires_pair'), ('cart-other','open',7,1,3,'optional');

insert into sb_hold.ticket_types(event_id,id,label,adjustment_minor,sort_order)
values ('cart-test','standard','Standard',0,0), ('cart-test','reduced','Reduced',-1000,1),
  ('cart-other','standard','Standard',0,0);

insert into sb_hold.seats(event_id,seat_id,section_id,row,number,run_id,run_order,price_minor,state,kind,pair_id,paired_seat_id)
values
  ('cart-test','a','test',1,1,'row',1,6500,'available','seat',null,null),
  ('cart-test','b','test',1,2,'row',2,6500,'available','seat',null,null),
  ('cart-test','c','test',1,3,'row',3,6500,'available','seat',null,null),
  ('cart-test','d','test',1,4,'row',4,6500,'available','seat',null,null),
  ('cart-test','sold','test',1,5,'row',5,6500,'sold','seat',null,null),
  ('cart-test','gap1','test',2,1,'gap',1,6500,'available','seat',null,null),
  ('cart-test','gap2','test',2,2,'gap',2,6500,'available','seat',null,null),
  ('cart-test','gap3','test',2,3,'gap',3,6500,'available','seat',null,null),
  ('cart-test','bay','test',3,1,'pair',1,6500,'available','wheelchair_bay','pair','companion'),
  ('cart-test','companion','test',3,2,'pair',2,6500,'available','companion_seat','pair','bay'),
  ('cart-other','a','test',1,1,'row',1,6500,'available','seat',null,null);

create function pg_temp.cart_call(p_seats text[], p_key text, p_hold uuid default null,
  p_owner text default repeat('a',64), p_ticket text default 'standard',
  p_version bigint default 7, p_orphan boolean default false, p_event text default 'cart-test')
returns jsonb language sql as $$
  select public.sb_sync_cart(p_event, p_owner,
    coalesce((select jsonb_agg(jsonb_build_object('seatId', id, 'ticketTypeId', p_ticket))
      from unnest(p_seats) as ids(id)), '[]'::jsonb), p_version, p_hold, p_key, p_orphan);
$$;

set local role service_role;
select public.sb_sync_cart(null,null,null,null,null,null,null);
reset role;

do $$
declare
  owner_a constant text := repeat('a',64);
  owner_b constant text := repeat('b',64);
  first_hold uuid;
  active_id uuid;
  order_id uuid;
  deadline timestamptz;
  result jsonb;
  order_result jsonb;
begin
  assert has_function_privilege('service_role','public.sb_sync_cart(text,text,jsonb,bigint,uuid,text,boolean)','EXECUTE');
  assert not has_function_privilege('anon','public.sb_sync_cart(text,text,jsonb,bigint,uuid,text,boolean)','EXECUTE');
  assert not has_function_privilege('authenticated','public.sb_sync_cart(text,text,jsonb,bigint,uuid,text,boolean)','EXECUTE');
  assert not has_table_privilege('service_role','sb_hold.cart_mutations','SELECT');
  assert (select relrowsecurity from pg_class where oid = 'sb_hold.cart_mutations'::regclass);
  assert public.sb_sync_cart('cart-test',owner_a,'[null]',7,null,'bad-shape',false)->>'code' = 'invalid_request';
  assert public.sb_sync_cart('cart-test',owner_a,'["a"]',7,null,'bad-shape',false)->>'code' = 'invalid_request';

  result := pg_temp.cart_call(array['a'],'initial-add');
  assert result->>'ok' = 'true', result::text;
  first_hold := (result#>>'{hold,id}')::uuid;
  deadline := (result#>>'{hold,expiresAt}')::timestamptz;
  assert deadline > clock_timestamp() + interval '599 seconds';
  assert jsonb_array_length(result#>'{hold,items}') = 1;
  assert pg_temp.cart_call(array['a'],'initial-add') = result;
  assert pg_temp.cart_call(array['b'],'initial-add')->>'code' = 'idempotency_key_reused';
  assert public.sb_checkout_begin('cart-test',owner_a,first_hold,'initial-checkout')->>'code' = 'below_minimum';
  assert not exists (select 1 from sb_hold.checkout_orders where event_id = 'cart-test');

  result := pg_temp.cart_call(array['a','b'],'second-add',first_hold);
  assert result->>'ok' = 'true', result::text;
  active_id := (result#>>'{hold,id}')::uuid;
  assert active_id <> first_hold;
  assert (result#>>'{hold,expiresAt}')::timestamptz = deadline;
  assert pg_temp.cart_call(array['b','a'],'second-add',first_hold) = result;
  assert pg_temp.cart_call(array['a'],'initial-add')->>'holdId' = active_id::text;
  assert pg_temp.cart_call(array['d'],'stale-expected',first_hold)->>'code' = 'cart_conflict';
  assert pg_temp.cart_call(array['d'],'stale-expected',active_id)->>'code' = 'idempotency_key_reused';
  assert pg_temp.cart_call(array['d'],'bare-expected')->>'holdId' = active_id::text;
  assert pg_temp.cart_call(array['a'],'wrong-event',active_id,owner_a,'standard',7,false,'cart-other')->>'code' = 'cart_conflict';

  result := pg_temp.cart_call(array['c'],'foreign-add',null,owner_b);
  assert result->>'ok' = 'true', result::text;
  assert pg_temp.cart_call(array[]::text[],'foreign-clear',active_id,owner_b)->>'code' = 'cart_conflict';
  assert pg_temp.cart_call(array['b','c','d'],'foreign-conflict',active_id)->>'code' = 'held';
  assert public.sb_current_hold('cart-test',owner_a)#>>'{hold,id}' = active_id::text;
  assert (select s.active_hold is null from sb_hold.seats s where s.event_id = 'cart-test' and s.seat_id = 'd');

  assert pg_temp.cart_call(array['b','sold'],'sold-add',active_id)->>'code' = 'unavailable';
  assert pg_temp.cart_call(array['a','b','c','d'],'over-limit',active_id)->>'code' = 'seat_limit';
  assert pg_temp.cart_call(array['a','b'],'invalid-type',active_id,owner_a,'missing')->>'code' = 'invalid_ticket_type';
  assert pg_temp.cart_call(array['b','companion'],'missing-bay',active_id)->>'code' = 'companion_requires_bay';
  assert pg_temp.cart_call(array['b','gap2'],'orphan-gap',active_id,owner_a,'standard',7,true)->>'code' = 'single_seat_gap';
  assert pg_temp.cart_call(array['b'],'old-version',active_id,owner_a,'standard',6)->>'code' = 'catalog_changed';

  result := pg_temp.cart_call(array['b'],'remove-seat',active_id);
  assert result->>'ok' = 'true', result::text;
  active_id := (result#>>'{hold,id}')::uuid;
  assert (select s.active_hold is null from sb_hold.seats s where s.event_id = 'cart-test' and s.seat_id = 'a');
  result := pg_temp.cart_call(array['b'],'update-type',active_id,owner_a,'reduced');
  assert result->>'ok' = 'true', result::text;
  assert (result#>>'{hold,subtotalMinor}')::integer = 5500;
  assert result#>>'{hold,items,0,ticketTypeId}' = 'reduced';
  assert (result#>>'{hold,expiresAt}')::timestamptz = deadline;
  active_id := (result#>>'{hold,id}')::uuid;
  assert public.sb_get_hold(active_id,owner_b)->>'code' = 'not_found';

  result := pg_temp.cart_call(array['bay','companion'],'add-pair',active_id);
  assert result->>'ok' = 'true', result::text;
  assert result#>>'{hold,items,0,kind}' = 'wheelchair_bay';
  assert result#>>'{hold,items,1,pairedSeatId}' = 'bay';
  active_id := (result#>>'{hold,id}')::uuid;

  order_result := public.sb_checkout_begin('cart-test',owner_a,active_id,'checkout-review');
  assert order_result->>'ok' = 'true', order_result::text;
  order_id := (order_result#>>'{order,id}')::uuid;
  assert pg_temp.cart_call(array[]::text[],'clear-creating',active_id)->>'code' = 'active_order_exists';
  result := public.sb_checkout_fail(order_id,owner_a,'review_required','checkout_compensation_pending');
  assert result#>>'{order,status}' = 'review_required', result::text;
  assert pg_temp.cart_call(array['b'],'edit-review',active_id)->>'code' = 'active_order_exists';
  assert public.sb_current_hold('cart-test',owner_a)#>>'{hold,id}' = active_id::text;
  update sb_hold.checkout_orders set requested_expires_at = extract(epoch from clock_timestamp())::bigint - 2
    where id = order_id;

  assert pg_temp.cart_call(array['d'],'edit-review',active_id)->>'code' = 'idempotency_key_reused';
  assert pg_temp.cart_call(array['b'],'edit-review',active_id)->>'code' = 'cart_conflict';
  assert public.sb_current_hold('cart-test',owner_a)#>>'{hold,id}' = active_id::text;

  result := pg_temp.cart_call(array['b','d'],'edit-after-review',active_id);
  assert result->>'ok' = 'true', result::text;
  active_id := (result#>>'{hold,id}')::uuid;
  order_result := public.sb_checkout_begin('cart-test',owner_a,active_id,'checkout-pending');
  assert order_result->>'ok' = 'true', order_result::text;
  order_id := (order_result#>>'{order,id}')::uuid;
  result := public.sb_checkout_attach(order_id,owner_a,'cs_test_cartfixture',
    'https://checkout.stripe.com/c/pay/cs_test_cartfixture',(order_result#>>'{order,requestedExpiresAt}')::bigint);
  assert result#>>'{order,status}' = 'pending_payment', result::text;
  assert pg_temp.cart_call(array[]::text[],'clear-pending')->>'code' = 'active_order_exists';
  assert pg_temp.cart_call(array['b'],'claim-pending',null,repeat('c',64))->>'code' = 'held';
  assert (select count(*) = 2 from sb_hold.seats where active_order = order_id);
  result := public.sb_checkout_close(order_id,owner_a,'cs_test_cartfixture','cancelled');
  assert result#>>'{order,status}' = 'cancelled', result::text;

  assert pg_temp.cart_call(array['a'],'clear-pending')->>'code' = 'idempotency_key_reused';
  assert pg_temp.cart_call(array[]::text[],'clear-pending')->>'code' = 'active_order_exists';
  assert public.sb_current_hold('cart-test',owner_a)->>'code' = 'not_found';

  result := pg_temp.cart_call(array['a'],'next-add');
  assert result->>'ok' = 'true', result::text;
  active_id := (result#>>'{hold,id}')::uuid;
  update sb_hold.seats s set expires_at = clock_timestamp() - interval '1 second' where s.active_hold = active_id;
  update sb_hold.holds set expires_at = clock_timestamp() - interval '1 second' where id = active_id;
  assert pg_temp.cart_call(array['a'],'next-add')->>'code' = 'cart_conflict';
  assert pg_temp.cart_call(array['a'],'expired-edit',active_id)->>'code' = 'cart_conflict';
  assert public.sb_current_hold('cart-test',owner_a)->>'code' = 'not_found';

  result := pg_temp.cart_call(array['a'],'new-after-expiry');
  assert result->>'ok' = 'true', result::text;
  active_id := (result#>>'{hold,id}')::uuid;
  update sb_hold.events set status = 'closed', version = 8 where id = 'cart-test';
  assert pg_temp.cart_call(array[]::text[],'clear-closed',active_id) = '{"ok":true,"hold":null}';
  assert pg_temp.cart_call(array[]::text[],'clear-closed',active_id) = '{"ok":true,"hold":null}';
  assert public.sb_current_hold('cart-test',owner_a)->>'code' = 'not_found';
  assert public.sb_current_hold('cart-test',owner_b)#>>'{hold,status}' = 'active';
end;
$$;

rollback;
