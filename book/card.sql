-- Sahlahaly booking — card payment on the public booking page.
--
-- The customer picks "الدفع بالكارد" only when the business has a gateway whose
-- keys passed the console's check (book_gateways.status = 'verified'). The page
-- never sees a key: it calls these three functions, and the provider call is
-- made from here with net.http_post.
--
-- Flow: start (fire the provider request) -> poll (collect the hosted checkout
-- url) -> customer pays on the provider's page -> pay-return page calls
-- card_return, which records the payment as pending against the provider's
-- reference. The business confirms it from the console like any other payment.
--
-- A booking whose card attempt never comes back releases its slot after 20
-- minutes (book_release_card_holds), using the same pending/confirmed capacity
-- rule api_booking_slots already applies.

alter table public.bookings
  add column if not exists card_provider text,
  add column if not exists card_ref text,
  add column if not exists card_token uuid,
  add column if not exists card_state text,
  add column if not exists card_hold_until timestamptz,
  add column if not exists card_request_id bigint;

create index if not exists bookings_card_token_idx on public.bookings (card_token);
create index if not exists bookings_card_hold_idx on public.bookings (card_hold_until)
  where card_hold_until is not null;

-- the gateway a customer may pay through: verified keys only, newest check first
create or replace function public.book_card_gateway(p_biz uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select to_jsonb(g) from (
    select provider, mode, config
      from public.book_gateways
     where business_id = p_biz
       and status = 'verified'
       and mode in ('test','live')
     order by checked_at desc nulls last, provider
     limit 1) g;
$$;
revoke all on function public.book_card_gateway(uuid) from public, anon, authenticated;

-- abandon an unfinished card attempt: the customer started a payment, never came
-- back, and never paid. Cancelling frees the slot under the existing capacity rule.
create or replace function public.book_release_card_holds()
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.bookings
     set status = 'cancelled', cancelled_at = now(), updated_at = now(),
         cancel_reason = coalesce(nullif(cancel_reason,''), 'الدفع بالكارد مامشيش في الوقت')
   where status = 'pending'
     and card_hold_until is not null
     and card_hold_until < now()
     and coalesce(card_state,'started') = 'started'
     and coalesce(paid_amount,0) = 0;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.book_release_card_holds() from public, anon, authenticated;

-- does this business take cards today?
create or replace function public.api_booking_card_available(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.businesses; g jsonb;
begin
  select * into b from public.businesses where slug = p_slug and status = 'active';
  if b.id is null then return jsonb_build_object('available', false); end if;
  if coalesce(b.currency,'EGP') <> 'EGP' then return jsonb_build_object('available', false); end if;
  g := public.book_card_gateway(b.id);
  if g is null then return jsonb_build_object('available', false); end if;
  return jsonb_build_object(
    'available', true,
    'provider', g->>'provider',
    'mode', g->>'mode',
    'label', case g->>'provider' when 'kashier' then 'كاشير' else 'بايموب' end);
end $$;
grant execute on function public.api_booking_card_available(text) to anon, authenticated;

-- step 1: check the booking, hold the slot, fire the provider request
create or replace function public.api_booking_card_start(p_slug text, p_reference text, p_phone text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  k public.bookings; b public.businesses; c public.customers;
  g jsonb; v_amount numeric(12,2); v_token uuid; v_req bigint; v_order text;
  v_url text; v_body jsonb; v_hdr jsonb; v_ret text; v_name text; v_item text;
begin
  perform public.book_release_card_holds();

  select bk.* into k
    from public.bookings bk join public.businesses b2 on b2.id = bk.business_id
   where b2.slug = p_slug
     and upper(btrim(bk.reference)) = upper(btrim(p_reference))
     and regexp_replace(coalesce((select phone from public.customers c2 where c2.id = bk.customer_id),''),'\D','','g')
         = regexp_replace(coalesce(p_phone,''),'\D','','g')
   limit 1;
  if k.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if k.status not in ('pending','confirmed') then
    return jsonb_build_object('ok', false, 'error', 'status', 'status_now', k.status::text);
  end if;

  select * into b from public.businesses where id = k.business_id;
  select * into c from public.customers where id = k.customer_id;
  g := public.book_card_gateway(k.business_id);
  if g is null then return jsonb_build_object('ok', false, 'error', 'no_gateway'); end if;

  v_amount := least(greatest(coalesce(k.due_now,0) - coalesce(k.paid_amount,0), 0),
                    greatest(coalesce(k.total_amount,0) - coalesce(k.paid_amount,0), 0));
  if v_amount <= 0 then return jsonb_build_object('ok', false, 'error', 'nothing_due'); end if;

  v_token := gen_random_uuid();
  v_order := k.reference || '-' || upper(substr(replace(v_token::text,'-',''),1,6));
  v_ret := 'https://sahlahaly.com/book/pay-return/?b=' || coalesce(b.slug,'') || '&ref=' || k.reference || '&t=' || v_token::text;

  select coalesce(nullif(sv.name_ar,''), sv.name, 'حجز') into v_item
    from public.services sv where sv.id = k.service_id;

  if g->>'provider' = 'kashier' then
    v_url := case when g->>'mode' = 'live'
                  then 'https://api.kashier.io/v3/payment/sessions'
                  else 'https://test-api.kashier.io/v3/payment/sessions' end;
    v_body := jsonb_build_object(
      'expireAt', to_char(now() + interval '20 minutes', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"'),
      'maxFailureAttempts', 3,
      'paymentType', 'credit',
      'amount', to_char(v_amount, 'FM999999990.00'),
      'currency', coalesce(b.currency,'EGP'),
      'order', v_order,
      'merchantId', g->'config'->>'merchant_id',
      'merchantRedirect', v_ret,
      'allowedMethods', 'card',
      'defaultMethod', 'card',
      'mode', g->>'mode',
      'description', 'حجز ' || k.reference,
      'metaData', jsonb_build_object('booking', k.reference),
      'customer', jsonb_build_object('reference', k.reference));
    v_hdr := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', g->'config'->>'secret',
      'api-key', g->'config'->>'api_key');
  else
    v_url := 'https://accept.paymob.com/v1/intention/';
    v_body := jsonb_build_object(
      'amount', round(v_amount * 100)::int,
      'currency', coalesce(b.currency,'EGP'),
      'payment_methods', jsonb_build_array((g->'config'->>'integration_id')::int),
      'items', jsonb_build_array(jsonb_build_object(
        'name', v_item, 'amount', round(v_amount * 100)::int, 'quantity', 1)),
      'billing_data', jsonb_build_object(
        'first_name', coalesce(nullif(c.name,''), 'Customer'),
        'last_name', '-',
        'phone_number', coalesce(nullif(c.phone,''), '0000000000'),
        'email', coalesce(nullif(c.email,''), 'customer@sahlahaly.com'),
        'country', 'EG'),
      'special_reference', k.reference,
      'redirection_url', v_ret,
      'expiration', 1200);
    v_hdr := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Token ' || coalesce(g->'config'->>'secret_key',''));
  end if;

  update public.bookings
     set card_provider = g->>'provider', card_token = v_token, card_state = 'started',
         card_ref = v_order, card_hold_until = now() + interval '20 minutes',
         card_request_id = null, updated_at = now()
   where id = k.id;

  select net.http_post(url := v_url, body := v_body, headers := v_hdr, timeout_milliseconds := 8000)
    into v_req;

  update public.bookings set card_request_id = v_req where id = k.id;

  return jsonb_build_object('ok', true, 'pending', true,
    'token', v_token, 'reference', k.reference, 'provider', g->>'provider',
    'amount', v_amount, 'currency', coalesce(b.currency,'EGP'));
end $$;
grant execute on function public.api_booking_card_start(text, text, text) to anon, authenticated;

-- step 2: collect the provider's answer and hand the page a checkout url
create or replace function public.api_booking_card_poll(p_slug text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  k public.bookings; r record; g jsonb; v_url text; v_body jsonb; v_pub text;
begin
  select bk.* into k
    from public.bookings bk join public.businesses b on b.id = bk.business_id
   where b.slug = p_slug and bk.card_token = p_token
   limit 1;
  if k.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if k.card_request_id is null then return jsonb_build_object('ok', true, 'pending', true); end if;

  select status_code, content, error_msg into r
    from net._http_response where id = k.card_request_id;
  if not found then return jsonb_build_object('ok', true, 'pending', true); end if;

  if r.status_code between 200 and 299 and r.content is not null then
    begin
      v_body := r.content::jsonb;
    exception when others then
      v_body := null;
    end;
    if v_body is not null then
      if k.card_provider = 'kashier' then
        v_url := v_body->>'sessionUrl';
      else
        g := public.book_card_gateway(k.business_id);
        v_pub := coalesce(g->'config'->>'public_key','');
        if coalesce(v_body->>'client_secret','') <> '' and v_pub <> '' then
          v_url := 'https://eg.checkout.paymob.com/?publicKey=' || v_pub
                   || '&clientSecret=' || (v_body->>'client_secret');
        end if;
      end if;
      if coalesce(v_url,'') <> '' then
        update public.bookings
           set card_ref = coalesce(nullif(v_body->>'sessionId',''), nullif(v_body->>'id',''), card_ref),
               updated_at = now()
         where id = k.id;
        return jsonb_build_object('ok', true, 'url', v_url);
      end if;
    end if;
  end if;

  -- the provider said no: drop the hold so the slot goes back
  update public.bookings
     set card_state = null, card_hold_until = null, card_provider = null,
         card_request_id = null, updated_at = now()
   where id = k.id;
  return jsonb_build_object('ok', false, 'error', 'provider',
    'status', r.status_code,
    'detail', left(coalesce(r.error_msg, r.content::text, ''), 300));
end $$;
grant execute on function public.api_booking_card_poll(text, uuid) to anon, authenticated;

-- step 3: the customer is back from the provider's page
create or replace function public.api_booking_card_return(p_slug text, p_reference text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.bookings; v_amount numeric(12,2);
begin
  select bk.* into k
    from public.bookings bk join public.businesses b on b.id = bk.business_id
   where b.slug = p_slug
     and upper(btrim(bk.reference)) = upper(btrim(p_reference))
     and (p_token is null or bk.card_token = p_token)
   limit 1;
  if k.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  if coalesce(k.card_state,'') = 'returned' then
    return jsonb_build_object('ok', true, 'reference', k.reference, 'status', k.status::text,
      'payment_status', k.payment_status::text, 'provider', k.card_provider, 'already', true);
  end if;

  -- no checkout was ever opened for this booking (the provider refused it, or the
  -- customer came back to a stale link): nothing to record, and no phantom payment.
  if coalesce(k.card_state,'') <> 'started' then
    return jsonb_build_object('ok', false, 'error', 'no_attempt', 'reference', k.reference,
      'status', k.status::text, 'payment_status', k.payment_status::text);
  end if;

  v_amount := least(greatest(coalesce(k.due_now,0) - coalesce(k.paid_amount,0), 0),
                    greatest(coalesce(k.total_amount,0) - coalesce(k.paid_amount,0), 0));

  insert into public.payments (business_id, booking_id, amount, kind, method, state, reference, notes, created_at)
  values (k.business_id, k.id, v_amount, 'payment'::payment_kind, 'card'::payment_method,
          'pending'::payment_state, coalesce(k.card_ref, k.reference),
          'دفع بالكارد — مستني تأكيد ' || coalesce(k.card_provider,'المزوّد'), now());

  update public.bookings
     set card_state = 'returned', card_hold_until = null, updated_at = now()
   where id = k.id;

  return jsonb_build_object('ok', true, 'reference', k.reference, 'status', k.status::text,
    'payment_status', k.payment_status::text, 'provider', k.card_provider, 'amount', v_amount);
end $$;
grant execute on function public.api_booking_card_return(text, text, uuid) to anon, authenticated;
