-- ---------------------------------------------------------------- clients
create or replace function public.book_console_clients(p_slug text, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := public.book_ctx(p_slug);
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email, 'notes', c.notes,
      'visits', (select count(*) from public.bookings k where k.customer_id = c.id and k.status in ('completed','confirmed')),
      'upcoming', (select count(*) from public.bookings k where k.customer_id = c.id and k.starts_at > now() and k.status in ('pending','confirmed')),
      'no_show', (select count(*) from public.bookings k where k.customer_id = c.id and k.status = 'no_show'),
      'spent', coalesce((select sum(p.amount) from public.payments p
                          where p.state = 'verified' and p.booking_id in (select id from public.bookings where customer_id = c.id)), 0),
      'last_visit', (select max(k.starts_at) from public.bookings k where k.customer_id = c.id and k.starts_at <= now())
    ) order by c.name)
    from public.customers c
    where c.business_id = v_biz
      and (p_q is null or p_q = '' or c.name ilike '%'||p_q||'%' or c.phone ilike '%'||p_q||'%')), '[]'::jsonb));
end $$;
grant execute on function public.book_console_clients(text, text) to authenticated;

create or replace function public.book_console_client(p_slug text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_c public.customers;
begin
  v_biz := public.book_ctx(p_slug);
  select * into v_c from public.customers where id = p_id and business_id = v_biz;
  if v_c.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true,
    'client', jsonb_build_object('id', v_c.id, 'name', v_c.name, 'phone', v_c.phone, 'email', v_c.email,
                                 'notes', v_c.notes, 'created_at', v_c.created_at,
      'spent', coalesce((select sum(p.amount) from public.payments p where p.state = 'verified'
                          and p.booking_id in (select id from public.bookings where customer_id = v_c.id)), 0),
      'no_show', (select count(*) from public.bookings k where k.customer_id = v_c.id and k.status = 'no_show')),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'reference', k.reference, 'start', k.starts_at, 'status', k.status::text,
        'service', coalesce(nullif(s.name_ar,''), s.name), 'total', k.total_amount, 'paid', k.paid_amount)
      order by k.starts_at desc)
      from public.bookings k left join public.services s on s.id = k.service_id
      where k.customer_id = v_c.id), '[]'::jsonb));
end $$;
grant execute on function public.book_console_client(text, uuid) to authenticated;

-- ------------------------------------------------------------ new booking
create or replace function public.book_console_booking_new(p_slug text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_biz uuid; v_s public.services; v_cust uuid; v_id uuid; v_ref text;
  v_start timestamptz; v_end timestamptz; v_name text; v_phone text; v_mode text; v_due numeric := 0;
  v_src public.booking_source;
begin
  v_biz := public.book_ctx(p_slug);
  select * into v_s from public.services where id = nullif(p->>'service_id','')::uuid and business_id = v_biz;
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'service'); end if;
  v_start := (p->>'start')::timestamptz;
  if v_start is null then return jsonb_build_object('ok', false, 'error', 'time'); end if;
  v_end := v_start + make_interval(mins => greatest(coalesce(v_s.duration_min, 30), 5));

  v_name := nullif(btrim(coalesce(p->>'name','')), '');
  v_phone := nullif(btrim(coalesce(p->>'phone','')), '');
  if v_name is null and v_phone is null then
    v_name := 'جاي من غير ميعاد';
  end if;

  if v_phone is not null then
    select id into v_cust from public.customers
     where business_id = v_biz and regexp_replace(coalesce(phone,''),'\D','','g') = regexp_replace(v_phone,'\D','','g')
     limit 1;
  end if;
  if v_cust is null then
    insert into public.customers (business_id, name, phone) values (v_biz, coalesce(v_name,'—'), v_phone) returning id into v_cust;
  elsif v_name is not null then
    update public.customers set name = v_name where id = v_cust;
  end if;

  v_mode := coalesce(nullif(v_s.payment_mode::text, ''), 'full');
  if v_mode = 'deposit' then
    v_due := case when coalesce(v_s.deposit,0) > 0 then v_s.deposit else round(coalesce(v_s.price,0) * 0.3, 2) end;
  elsif v_mode = 'on_arrival' then
    v_due := 0;
  else
    v_due := coalesce(v_s.price, 0);
  end if;

  v_src := coalesce(nullif(p->>'source','')::public.booking_source, 'dashboard');

  for i in 1..5 loop
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text,'-',''), 1, 8));
    begin
      insert into public.bookings (business_id, reference, customer_id, service_id, employee_id,
        starts_at, ends_at, status, payment_status, source, total_amount, paid_amount, currency,
        due_now, payment_mode, customer_notes, internal_notes, created_by)
      values (v_biz, v_ref, v_cust, v_s.id, nullif(p->>'employee_id','')::uuid,
        v_start, v_end, 'confirmed', 'unpaid', v_src, coalesce(v_s.price,0), 0,
        coalesce((select currency from public.businesses where id = v_biz), 'EGP'),
        v_due, v_mode, nullif(p->>'customer_note',''), nullif(p->>'note',''), public.book_me())
      returning id into v_id;
      exit;
    exception when unique_violation then v_id := null;
    end;
  end loop;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'reference'); end if;

  insert into public.booking_events (booking_id, type, to_status, actor_user_id, note)
  values (v_id, 'created', 'confirmed', public.book_me(), 'من لوحة الحجوزات');

  return jsonb_build_object('ok', true, 'id', v_id, 'reference', v_ref, 'due_now', v_due, 'total', coalesce(v_s.price,0));
end $$;
grant execute on function public.book_console_booking_new(text, jsonb) to authenticated;

-- ---------------------------------------------------------------- checkout
create or replace function public.book_console_checkout(p_slug text, p_booking uuid, p_amount numeric, p_method text default 'cash')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_k public.bookings; v_paid numeric; v_left numeric;
begin
  v_biz := public.book_ctx(p_slug);
  select * into v_k from public.bookings where id = p_booking and business_id = v_biz;
  if v_k.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if coalesce(p_amount, 0) <= 0 then return jsonb_build_object('ok', false, 'error', 'amount'); end if;

  insert into public.payments (business_id, booking_id, amount, kind, method, state, paid_at, recorded_by)
  values (v_biz, v_k.id, p_amount, 'payment', coalesce(nullif(p_method,'')::public.payment_method, 'cash'), 'verified', now(), public.book_me());

  v_paid := coalesce(v_k.paid_amount, 0) + p_amount;
  v_left := greatest(coalesce(v_k.total_amount, 0) - v_paid, 0);
  update public.bookings set
    paid_amount = v_paid,
    payment_status = (case when v_left <= 0 then 'paid' else 'partial' end)::public.payment_status,
    status = case when v_left <= 0 and status = 'confirmed' then 'completed' else status end,
    completed_at = case when v_left <= 0 and status = 'confirmed' then now() else completed_at end,
    updated_at = now()
  where id = v_k.id;

  insert into public.booking_events (booking_id, type, note, actor_user_id)
  values (v_k.id, 'payment', 'تحصيل ' || p_amount || ' ' || coalesce(p_method,'cash'), public.book_me());

  return jsonb_build_object('ok', true, 'paid', v_paid, 'left', v_left);
end $$;
grant execute on function public.book_console_checkout(text, uuid, numeric, text) to authenticated;

-- -------------------------------------------------------------- reschedule
create or replace function public.book_console_reschedule(p_slug text, p_booking uuid, p_start timestamptz)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_k public.bookings; v_len interval;
begin
  v_biz := public.book_ctx(p_slug);
  select * into v_k from public.bookings where id = p_booking and business_id = v_biz;
  if v_k.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  v_len := coalesce(v_k.ends_at - v_k.starts_at, interval '30 minutes');
  update public.bookings set starts_at = p_start, ends_at = p_start + v_len, updated_at = now() where id = v_k.id;
  insert into public.booking_events (booking_id, type, note, actor_user_id)
  values (v_k.id, 'rescheduled', 'الموعد اتأجل', public.book_me());
  return jsonb_build_object('ok', true, 'start', p_start, 'end', p_start + v_len);
end $$;
grant execute on function public.book_console_reschedule(text, uuid, timestamptz) to authenticated;

-- ------------------------------------------------------------ bulk cancel
create or replace function public.book_console_cancel_many(p_slug text, p_ids uuid[], p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; n int;
begin
  v_biz := public.book_ctx(p_slug);
  with upd as (
    update public.bookings set status = 'cancelled', cancelled_at = now(), updated_at = now(),
      cancel_reason = coalesce(nullif(p_reason,''), 'اتلغى من لوحة الحجوزات')
    where business_id = v_biz and id = any(p_ids) and status in ('pending','confirmed')
    returning id)
  select count(*) into n from upd;
  return jsonb_build_object('ok', true, 'cancelled', n);
end $$;
grant execute on function public.book_console_cancel_many(text, uuid[], text) to authenticated;
