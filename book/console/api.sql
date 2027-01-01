-- Sahlahaly booking console API.
-- The console page is static and anonymous; every call it makes lands here.
-- A call is allowed only when the caller's Supabase Auth email belongs to an
-- active membership (owner/manager) of the business whose slug is passed in.
-- Tables stay closed to browsers; only these functions are granted, and only to
-- the `authenticated` role (never anon).

create table if not exists public.book_gateways (
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null check (provider in ('kashier','paymob')),
  mode text not null default 'test' check (mode in ('test','live')),
  config jsonb not null default '{}'::jsonb,
  merchant_label text,
  status text not null default 'unverified' check (status in ('unverified','checking','verified','error','off')),
  check_request_id bigint,
  checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, provider)
);
revoke all on public.book_gateways from public, anon, authenticated;

create or replace function public.book_me()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select u.id from public.users u
   where lower(u.email) = lower(coalesce(auth.jwt()->>'email','')) and u.is_active
   limit 1;
$$;

create or replace function public.book_ctx(p_slug text)
returns uuid language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_biz uuid;
begin
  v_uid := public.book_me();
  if v_uid is null then raise exception 'auth' using errcode = '28000'; end if;
  select b.id into v_biz
    from public.businesses b
    join public.memberships m on m.business_id = b.id
   where b.slug = p_slug and m.user_id = v_uid and m.is_active
     and m.role::text in ('owner','manager','administrator')
   limit 1;
  if v_biz is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return v_biz;
end $$;

create or replace function public.book_tz(p_biz uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(nullif(timezone,''), 'Africa/Cairo') from public.businesses where id = p_biz;
$$;

-- who am I + which businesses may I open
create or replace function public.book_console_me()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid; v_email text; v_name text; v_biz jsonb;
begin
  v_email := coalesce(auth.jwt()->>'email','');
  v_uid := public.book_me();
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'auth', 'email', v_email); end if;
  select u.name into v_name from public.users u where u.id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object('slug', b.slug, 'name', coalesce(nullif(b.name_ar,''), b.name), 'role', m.role::text, 'kind', b.kind::text, 'currency', b.currency, 'logo', b.logo_url, 'brand', b.brand_color) order by b.created_at), '[]'::jsonb)
    into v_biz
    from public.businesses b join public.memberships m on m.business_id = b.id
   where m.user_id = v_uid and m.is_active and m.role::text in ('owner','manager','administrator');
  return jsonb_build_object('ok', true, 'user', jsonb_build_object('name', coalesce(v_name, split_part(v_email,'@',1)), 'email', v_email), 'businesses', v_biz);
end $$;

-- the shell: business, settings, subscription, gateway state
create or replace function public.book_console_boot(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  select jsonb_build_object(
    'ok', true,
    'today', to_char(now() at time zone v_tz, 'YYYY-MM-DD'),
    'business', (select jsonb_build_object(
        'id', b.id, 'slug', b.slug, 'name', coalesce(nullif(b.name_ar,''), b.name), 'name_en', b.name,
        'kind', b.kind::text, 'currency', b.currency, 'timezone', v_tz,
        'phone', b.phone, 'email', b.email, 'address', b.address_line, 'city', b.city,
        'logo', b.logo_url, 'brand', b.brand_color, 'status', b.status)
      from public.businesses b where b.id = v_biz),
    'settings', (select jsonb_build_object(
        'cancellation_window_hours', s.cancellation_window_hours, 'requires_approval', s.requires_approval,
        'min_notice_min', s.min_notice_min, 'max_advance_days', s.max_advance_days,
        'slot_interval_min', s.slot_interval_min, 'default_capacity', s.default_capacity,
        'deposit_percent', s.deposit_percent, 'tax_rate', s.tax_rate,
        'invoice_prefix', s.invoice_prefix, 'invoice_next_number', s.invoice_next_number,
        'invoice_terms_ar', s.invoice_terms_ar, 'invoice_footer_ar', s.invoice_footer_ar,
        'invoice_show_tax', s.invoice_show_tax, 'booking_ref_prefix', s.booking_ref_prefix,
        'notify_email', s.notify_email, 'max_per_day', s.max_per_day)
      from public.business_settings s where s.business_id = v_biz),
    'subscription', (select jsonb_build_object(
        'status', x.status, 'starts_at', x.starts_at, 'ends_at', x.ends_at,
        'price', x.price, 'currency', x.currency, 'paid_at', x.paid_at)
      from public.subscriptions x where x.business_id = v_biz and x.closed_at is null
      order by x.created_at desc limit 1),
    'gateways', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object(
          'provider', g.provider, 'status', g.status, 'mode', g.mode, 'label', g.merchant_label,
          'checked_at', g.checked_at, 'error', g.last_error,
          'fields', (select jsonb_object_agg(kv.key, case when kv.key in ('merchant_id','integration_id','iframe_id') then kv.value else '••••' end)
                       from jsonb_each_text(g.config) kv where kv.key not in ('api_key','secret','secret_key','hmac','payment_key'))) as x
          from public.book_gateways g where g.business_id = v_biz) q), '[]'::jsonb),
    'badges', jsonb_build_object(
      'pending', (select count(*) from public.bookings k where k.business_id = v_biz and k.status = 'pending'),
      'proofs', (select count(*) from public.booking_payment_proofs p where p.business_id = v_biz and p.state = 'pending'))
  ) into out;
  return out;
end $$;

-- overview: the numbers a salon owner opens the console for
create or replace function public.book_console_overview(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; v_today date; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  v_today := (now() at time zone v_tz)::date;
  select jsonb_build_object(
    'ok', true,
    'tiles', jsonb_build_object(
      'today', (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = v_today and k.status::text in ('pending','confirmed','completed')),
      'today_paid', (select coalesce(sum(k.paid_amount),0) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = v_today and k.status::text in ('pending','confirmed','completed')),
      'week', (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date between v_today and v_today + 6 and k.status::text in ('pending','confirmed')),
      'pending', (select count(*) from public.bookings k where k.business_id = v_biz and k.status = 'pending'),
      'proofs', (select count(*) from public.booking_payment_proofs p where p.business_id = v_biz and p.state = 'pending'),
      'revenue_month', (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and date_trunc('month', coalesce(p.paid_at, p.created_at) at time zone v_tz) = date_trunc('month', now() at time zone v_tz)),
      'booked_month', (select coalesce(sum(k.total_amount),0) from public.bookings k where k.business_id = v_biz and k.status::text <> 'cancelled' and date_trunc('month', k.starts_at at time zone v_tz) = date_trunc('month', now() at time zone v_tz)),
      'revenue_prev_month', (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and date_trunc('month', coalesce(p.paid_at, p.created_at) at time zone v_tz) = date_trunc('month', now() at time zone v_tz) - interval '1 month'),
      'due', (select coalesce(sum(k.total_amount - k.paid_amount),0) from public.bookings k where k.business_id = v_biz and k.status::text in ('pending','confirmed') and k.starts_at >= now() - interval '1 day'),
      'customers', (select count(*) from public.customers c where c.business_id = v_biz),
      'avg_ticket', (select coalesce(round(avg(k.total_amount),0),0) from public.bookings k where k.business_id = v_biz and k.status::text in ('confirmed','completed')),
      'no_show_30', (select count(*) from public.bookings k where k.business_id = v_biz and k.status = 'no_show' and k.starts_at >= now() - interval '30 days')
    ),
    'series', coalesce((select jsonb_agg(jsonb_build_object('d', d::text, 'count', c, 'money', m) order by d) from (
        select g.d::date as d,
               (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = g.d::date and k.status::text <> 'cancelled') as c,
               (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date = g.d::date) as m
          from generate_series(v_today - 13, v_today, interval '1 day') g(d)) t), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(x order by ord) from (
        select (k.starts_at at time zone v_tz) as ord,
               jsonb_build_object('id', k.id, 'reference', k.reference, 'starts_at', k.starts_at, 'status', k.status::text,
                 'payment_status', k.payment_status::text, 'service', coalesce(nullif(s.name_ar,''), s.name),
                 'customer', c.name, 'phone', c.phone, 'total', k.total_amount, 'paid', k.paid_amount, 'due_now', k.due_now,
                 'payment_mode', k.payment_mode) as x
          from public.bookings k
          left join public.services s on s.id = k.service_id
          left join public.customers c on c.id = k.customer_id
         where k.business_id = v_biz and k.starts_at >= now() - interval '2 hours' and k.status::text in ('pending','confirmed')
         order by k.starts_at limit 8) q), '[]'::jsonb),
    'top_services', coalesce((select jsonb_agg(jsonb_build_object('name', n, 'count', c, 'money', m) order by c desc) from (
        select coalesce(nullif(s.name_ar,''), s.name, 'خدمة') as n, count(*) as c, coalesce(sum(k.total_amount),0) as m
          from public.bookings k left join public.services s on s.id = k.service_id
         where k.business_id = v_biz and k.status::text <> 'cancelled' and k.starts_at >= now() - interval '90 days'
         group by 1 order by 2 desc limit 5) t), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- bookings list
create or replace function public.book_console_bookings(
  p_slug text, p_status text default null, p_from date default null, p_to date default null,
  p_q text default null, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  select jsonb_build_object('ok', true,
    'counts', (select jsonb_object_agg(s, n) from (
        select k.status::text as s, count(*) as n from public.bookings k where k.business_id = v_biz group by 1) c),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'reference', k.reference, 'starts_at', k.starts_at, 'status', k.status::text,
        'payment_status', k.payment_status::text, 'service', coalesce(nullif(s.name_ar,''), s.name),
        'customer', c.name, 'phone', c.phone, 'email', c.email,
        'total', k.total_amount, 'paid', k.paid_amount, 'due_now', k.due_now, 'payment_mode', k.payment_mode,
        'source', k.source::text, 'notes', k.customer_notes, 'proofs', (select count(*) from public.booking_payment_proofs p where p.booking_id = k.id))
      order by k.starts_at desc)
      from (select * from public.bookings b where b.business_id = v_biz
             and (p_status is null or p_status = '' or b.status::text = p_status)
             and (p_from is null or (b.starts_at at time zone v_tz)::date >= p_from)
             and (p_to is null or (b.starts_at at time zone v_tz)::date <= p_to)
             and (p_q is null or p_q = '' or b.reference ilike '%'||p_q||'%' or exists (
                   select 1 from public.customers cc where cc.id = b.customer_id
                    and (cc.name ilike '%'||p_q||'%' or cc.phone ilike '%'||p_q||'%')))
             order by b.starts_at desc limit greatest(1, least(coalesce(p_limit,100), 300))) k
      left join public.services s on s.id = k.service_id
      left join public.customers c on c.id = k.customer_id), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- one booking, with its log and money
create or replace function public.book_console_booking(p_slug text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  select jsonb_build_object('ok', true,
    'booking', (select jsonb_build_object(
        'id', k.id, 'reference', k.reference, 'starts_at', k.starts_at, 'ends_at', k.ends_at,
        'status', k.status::text, 'payment_status', k.payment_status::text, 'source', k.source::text,
        'service', coalesce(nullif(s.name_ar,''), s.name), 'service_id', k.service_id,
        'customer', c.name, 'phone', c.phone, 'email', c.email,
        'subtotal', k.subtotal, 'discount', k.discount_amount, 'tax', k.tax_amount,
        'total', k.total_amount, 'paid', k.paid_amount, 'due_now', k.due_now,
        'currency', k.currency, 'notes', k.customer_notes, 'internal', k.internal_notes,
        'created_at', k.created_at, 'payment_mode', k.payment_mode)
      from public.bookings k
      left join public.services s on s.id = k.service_id
      left join public.customers c on c.id = k.customer_id
      where k.id = p_id and k.business_id = v_biz),
    'events', coalesce((select jsonb_agg(jsonb_build_object('type', e.type, 'from', e.from_status, 'to', e.to_status, 'note', e.note, 'at', e.created_at) order by e.created_at desc)
      from public.booking_events e where e.booking_id = p_id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'kind', p.kind::text, 'method', p.method::text, 'state', p.state::text, 'paid_at', p.paid_at, 'notes', p.notes) order by p.created_at desc)
      from public.payments p where p.booking_id = p_id), '[]'::jsonb),
    'proofs', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'state', pr.state, 'method', pr.method_label, 'from_name', pr.from_name, 'from_phone', pr.from_phone, 'transferred_at', pr.transferred_at, 'mime', pr.mime_type, 'bytes', pr.byte_size, 'created_at', pr.created_at) order by pr.created_at desc)
      from public.booking_payment_proofs pr where pr.booking_id = p_id), '[]'::jsonb),
    'invoice', (select jsonb_build_object('id', i.id, 'number', i.number, 'issued_at', i.issued_at, 'total', i.total) from public.invoices i where i.booking_id = p_id order by i.created_at desc limit 1)
  ) into out;
  return out;
end $$;

-- status changes: confirm / cancel / complete / no_show / paid
create or replace function public.book_console_booking_set(p_slug text, p_id uuid, p_action text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_uid uuid; v_from text; v_to text; v_status text; v_total numeric; v_paid numeric;
begin
  v_biz := public.book_ctx(p_slug);
  v_uid := public.book_me();
  select k.status::text, k.total_amount, k.paid_amount into v_from, v_total, v_paid
    from public.bookings k where k.id = p_id and k.business_id = v_biz;
  if v_from is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if p_action = 'confirm' then v_to := 'confirmed';
  elsif p_action = 'cancel' then v_to := 'cancelled';
  elsif p_action = 'complete' then v_to := 'completed';
  elsif p_action = 'no_show' then v_to := 'no_show';
  elsif p_action = 'reject' then v_to := 'rejected';
  elsif p_action = 'paid' then v_to := null;
  else return jsonb_build_object('ok', false, 'error', 'action'); end if;

  if p_action = 'paid' then
    update public.bookings set paid_amount = total_amount,
      payment_status = 'paid'::payment_status, updated_at = now()
     where id = p_id and business_id = v_biz;
    insert into public.payments (business_id, booking_id, amount, kind, method, state, recorded_by, paid_at, notes)
    values (v_biz, p_id, greatest(v_total - v_paid, 0), 'payment', 'cash', 'verified', v_uid, now(), coalesce(p_reason, 'تحصيل من الكونسول'));
    insert into public.booking_events (booking_id, type, from_status, to_status, actor_user_id, note)
    values (p_id, 'payment_recorded', v_from, v_from, v_uid, coalesce(p_reason, 'تحصيل من الكونسول'));
    return jsonb_build_object('ok', true, 'status', v_from, 'paid', true);
  end if;

  update public.bookings set status = v_to::booking_status, updated_at = now(),
      confirmed_at = case when v_to = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
      cancelled_at = case when v_to in ('cancelled','rejected') then now() else cancelled_at end,
      completed_at = case when v_to = 'completed' then now() else completed_at end,
      cancel_reason = case when v_to in ('cancelled','rejected') then p_reason else cancel_reason end
   where id = p_id and business_id = v_biz;
  insert into public.booking_events (booking_id, type, from_status, to_status, actor_user_id, note)
  values (p_id, p_action, v_from, v_to, v_uid, p_reason);
  return jsonb_build_object('ok', true, 'status', v_to);
end $$;

-- money screen: proofs waiting, methods, totals
create or replace function public.book_console_payments(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  select jsonb_build_object('ok', true,
    'totals', jsonb_build_object(
      'collected_month', (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and date_trunc('month', coalesce(p.paid_at, p.created_at) at time zone v_tz) = date_trunc('month', now() at time zone v_tz)),
      'pending_proofs', (select count(*) from public.booking_payment_proofs p where p.business_id = v_biz and p.state = 'pending'),
      'awaiting_money', (select coalesce(sum(k.total_amount - k.paid_amount),0) from public.bookings k where k.business_id = v_biz and k.status::text in ('pending','confirmed') and k.starts_at >= now() - interval '1 day'),
      'refunded', (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.kind = 'refund')
    ),
    'proofs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', pr.id, 'booking_id', pr.booking_id, 'reference', k.reference, 'customer', c.name, 'phone', c.phone,
        'service', coalesce(nullif(s.name_ar,''), s.name), 'starts_at', k.starts_at, 'booking_status', k.status::text,
        'amount', k.due_now, 'total', k.total_amount, 'method', coalesce(pr.method_label, m.label),
        'from_name', pr.from_name, 'from_phone', pr.from_phone, 'transferred_at', pr.transferred_at,
        'mime', pr.mime_type, 'bytes', pr.byte_size, 'state', pr.state, 'created_at', pr.created_at)
      order by pr.created_at desc)
      from public.booking_payment_proofs pr
      left join public.bookings k on k.id = pr.booking_id
      left join public.customers c on c.id = k.customer_id
      left join public.services s on s.id = k.service_id
      left join public.payment_methods m on m.id = pr.payment_method_id
      where pr.business_id = v_biz), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind::text, 'label', m.label, 'active', m.is_active, 'handle', m.handle,
        'account_name', m.account_name, 'account_number', m.account_number, 'iban', m.iban, 'bank_name', m.bank_name,
        'swift', m.swift, 'fawry_code', m.fawry_code, 'instructions', m.instructions, 'sort_order', m.sort_order,
        'is_international', m.is_international, 'logo', m.logo_mime is not null) order by m.sort_order, m.label)
      from public.payment_methods m where m.business_id = v_biz), '[]'::jsonb),
    'gateways', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object(
          'provider', g.provider, 'status', g.status, 'mode', g.mode, 'label', g.merchant_label,
          'checked_at', g.checked_at, 'error', g.last_error,
          'fields', (select jsonb_object_agg(kv.key, case when kv.key in ('merchant_id','integration_id','iframe_id') then kv.value else '••••' end)
                       from jsonb_each_text(g.config) kv where kv.key not in ('api_key','secret','secret_key','hmac','payment_key'))) as x
          from public.book_gateways g where g.business_id = v_biz) q), '[]'::jsonb),
    'by_method', coalesce((select jsonb_agg(jsonb_build_object('method', n, 'count', c, 'money', m) order by m desc) from (
        select coalesce(p.method::text, 'other') as n, count(*) as c, coalesce(sum(p.amount),0) as m
          from public.payments p where p.business_id = v_biz and p.state = 'verified' group by 1) t), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- the proof image itself
create or replace function public.book_console_proof(p_slug text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_mime text; v_data bytea;
begin
  v_biz := public.book_ctx(p_slug);
  select mime_type, data into v_mime, v_data from public.booking_payment_proofs
   where id = p_id and business_id = v_biz;
  if v_data is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  return jsonb_build_object('ok', true, 'mime', coalesce(v_mime,'image/jpeg'), 'b64', encode(v_data, 'base64'));
end $$;

-- approve or reject a transfer proof
create or replace function public.book_console_proof_review(p_slug text, p_id uuid, p_decision text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_uid uuid; v_booking uuid; v_amount numeric; v_total numeric; v_paid numeric; v_state text;
begin
  v_biz := public.book_ctx(p_slug);
  v_uid := public.book_me();
  select pr.booking_id, k.due_now, k.total_amount, k.paid_amount, pr.state
    into v_booking, v_amount, v_total, v_paid, v_state
    from public.booking_payment_proofs pr join public.bookings k on k.id = pr.booking_id
   where pr.id = p_id and pr.business_id = v_biz;
  if v_booking is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if p_decision not in ('approve','reject') then return jsonb_build_object('ok', false, 'error', 'decision'); end if;

  if p_decision = 'approve' then
    update public.booking_payment_proofs set state = 'approved', reviewed_at = now(), reviewed_by = v_uid where id = p_id;
    insert into public.payments (business_id, booking_id, amount, kind, method, state, recorded_by, paid_at, notes)
    values (v_biz, v_booking, coalesce(nullif(v_amount,0), v_total), 'deposit', 'bank_transfer', 'verified', v_uid, now(), coalesce(p_note, 'إثبات تحويل مقبول'));
    update public.bookings set paid_amount = least(paid_amount + coalesce(nullif(v_amount,0), v_total), total_amount),
        payment_status = case when paid_amount + coalesce(nullif(v_amount,0), v_total) >= total_amount then 'paid'::payment_status else 'partial'::payment_status end,
        status = case when status::text = 'pending' then 'confirmed'::booking_status else status end,
        confirmed_at = case when status::text = 'pending' then now() else confirmed_at end,
        updated_at = now()
     where id = v_booking;
    insert into public.booking_events (booking_id, type, from_status, to_status, actor_user_id, note)
    values (v_booking, 'proof_approved', null, 'confirmed', v_uid, coalesce(p_note, 'إثبات تحويل مقبول'));
  else
    update public.booking_payment_proofs set state = 'rejected', reviewed_at = now(), reviewed_by = v_uid where id = p_id;
    insert into public.booking_events (booking_id, type, from_status, to_status, actor_user_id, note)
    values (v_booking, 'proof_rejected', null, null, v_uid, coalesce(p_note, 'إثبات تحويل مرفوض'));
  end if;
  return jsonb_build_object('ok', true, 'decision', p_decision);
end $$;

-- services with their photo gallery
create or replace function public.book_console_services(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  select jsonb_build_object('ok', true,
    'services', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', coalesce(nullif(s.name_ar,''), s.name), 'name_ar', s.name_ar, 'name_en', s.name,
        'desc', s.description, 'min', s.duration_min, 'price', s.price, 'capacity', s.capacity,
        'mode', s.payment_mode::text, 'deposit', s.deposit_amount, 'active', s.is_active,
        'photos', coalesce((select jsonb_agg(jsonb_build_object('id', md.id, 'cover', md.is_cover, 'bytes', md.byte_size, 'mime', md.mime_type) order by md.is_cover desc, md.sort_order, md.created_at)
                            from public.media md where md.business_id = v_biz and md.owner_type = 'service' and md.owner_id = s.id), '[]'::jsonb),
        'bookings30', (select count(*) from public.bookings k where k.business_id = v_biz and k.service_id = s.id and k.starts_at >= now() - interval '30 days' and k.status::text <> 'cancelled'))
      order by s.is_active desc, coalesce(s.name_ar, s.name))
      from public.services s where s.business_id = v_biz), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(nullif(c.name_ar,''), c.name)) order by c.name)
      from public.service_categories c where c.business_id = v_biz), '[]'::jsonb)
  ) into out;
  return out;
end $$;

create or replace function public.book_console_service_save(p_slug text, p_service jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_id uuid; v_name text; v_price numeric; v_min int;
begin
  v_biz := public.book_ctx(p_slug);
  v_id := nullif(p_service->>'id','')::uuid;
  v_name := nullif(trim(coalesce(p_service->>'name','')), '');
  if v_name is null then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  v_price := coalesce(nullif(p_service->>'price','')::numeric, 0);
  v_min := coalesce(nullif(p_service->>'min','')::int, 30);
  if v_min < 5 then return jsonb_build_object('ok', false, 'error', 'duration'); end if;

  if v_id is null then
    insert into public.services (business_id, name, name_ar, description, duration_min, price, capacity, deposit_amount, payment_mode, is_active, color)
    values (v_biz, coalesce(nullif(p_service->>'name_en',''), v_name), v_name, nullif(p_service->>'desc',''),
            v_min, v_price, coalesce(nullif(p_service->>'capacity','')::int, 1),
            nullif(p_service->>'deposit','')::numeric,
            coalesce(nullif(p_service->>'mode','')::service_payment_mode, 'on_arrival'::service_payment_mode),
            coalesce((p_service->>'active')::boolean, true), coalesce(nullif(p_service->>'color',''), '#6d28d9'))
    returning id into v_id;
  else
    update public.services set
      name_ar = v_name,
      name = coalesce(nullif(p_service->>'name_en',''), name),
      description = nullif(p_service->>'desc',''),
      duration_min = v_min, price = v_price,
      capacity = coalesce(nullif(p_service->>'capacity','')::int, capacity),
      deposit_amount = nullif(p_service->>'deposit','')::numeric,
      payment_mode = coalesce(nullif(p_service->>'mode','')::service_payment_mode, payment_mode),
      is_active = coalesce((p_service->>'active')::boolean, is_active),
      updated_at = now()
    where id = v_id and business_id = v_biz;
    if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.book_console_service_del(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_used int;
begin
  v_biz := public.book_ctx(p_slug);
  select count(*) into v_used from public.bookings k where k.business_id = v_biz and k.service_id = p_id;
  if v_used > 0 then
    update public.services set is_active = false, updated_at = now() where id = p_id and business_id = v_biz;
    return jsonb_build_object('ok', true, 'archived', true);
  end if;
  delete from public.media where business_id = v_biz and owner_type = 'service' and owner_id = p_id;
  delete from public.services where id = p_id and business_id = v_biz;
  return jsonb_build_object('ok', true, 'deleted', true);
end $$;

create or replace function public.book_console_photo_add(p_slug text, p_service uuid, p_mime text, p_b64 text, p_cover boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_bytes bytea; v_n int; v_id uuid;
begin
  v_biz := public.book_ctx(p_slug);
  if not exists (select 1 from public.services where id = p_service and business_id = v_biz) then
    return jsonb_build_object('ok', false, 'error', 'service');
  end if;
  v_bytes := decode(coalesce(p_b64,''), 'base64');
  if octet_length(v_bytes) = 0 then return jsonb_build_object('ok', false, 'error', 'file'); end if;
  if octet_length(v_bytes) > 4 * 1024 * 1024 then return jsonb_build_object('ok', false, 'error', 'too_big'); end if;
  select count(*) into v_n from public.media where business_id = v_biz and owner_type = 'service' and owner_id = p_service;
  if v_n >= 10 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  insert into public.media (business_id, owner_type, owner_id, mime_type, byte_size, data, sort_order, is_cover)
  values (v_biz, 'service', p_service, coalesce(nullif(p_mime,''),'image/jpeg'), octet_length(v_bytes), v_bytes, v_n, v_n = 0 or coalesce(p_cover,false))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'count', v_n + 1);
end $$;

create or replace function public.book_console_photo_del(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_service uuid; v_was_cover boolean;
begin
  v_biz := public.book_ctx(p_slug);
  select owner_id, is_cover into v_service, v_was_cover from public.media
   where id = p_id and business_id = v_biz and owner_type = 'service';
  if v_service is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  delete from public.media where id = p_id;
  if v_was_cover then
    update public.media set is_cover = true where id = (select id from public.media
      where business_id = v_biz and owner_type = 'service' and owner_id = v_service
      order by sort_order, created_at limit 1);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.book_console_photo_cover(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_service uuid;
begin
  v_biz := public.book_ctx(p_slug);
  select owner_id into v_service from public.media where id = p_id and business_id = v_biz and owner_type = 'service';
  if v_service is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  update public.media set is_cover = (id = p_id)
   where business_id = v_biz and owner_type = 'service' and owner_id = v_service;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.book_console_photo_get(p_slug text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_mime text; v_data bytea;
begin
  v_biz := public.book_ctx(p_slug);
  select mime_type, data into v_mime, v_data from public.media where id = p_id and business_id = v_biz;
  if v_data is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  return jsonb_build_object('ok', true, 'mime', coalesce(v_mime,'image/jpeg'), 'b64', encode(v_data, 'base64'));
end $$;

-- payment methods the business offers (transfer / cash), edited from the console
create or replace function public.book_console_method_save(p_slug text, p_method jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_id uuid; v_kind text;
begin
  v_biz := public.book_ctx(p_slug);
  v_id := nullif(p_method->>'id','')::uuid;
  v_kind := coalesce(nullif(p_method->>'kind',''), 'other');
  if v_kind not in ('instapay','fawry','wallet','bank_transfer','cash','other','payment_link') then
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  if coalesce(trim(p_method->>'label'),'') = '' then return jsonb_build_object('ok', false, 'error', 'label'); end if;
  if v_id is null then
    insert into public.payment_methods (business_id, kind, label, account_name, handle, instructions, is_active, sort_order, account_number, iban, bank_name, swift, fawry_code)
    values (v_biz, v_kind::payment_method_kind, p_method->>'label', nullif(p_method->>'account_name',''),
            nullif(p_method->>'handle',''), nullif(p_method->>'instructions',''),
            coalesce((p_method->>'active')::boolean, true), coalesce(nullif(p_method->>'sort_order','')::int, 0),
            nullif(p_method->>'account_number',''), nullif(p_method->>'iban',''), nullif(p_method->>'bank_name',''),
            nullif(p_method->>'swift',''), nullif(p_method->>'fawry_code',''))
    returning id into v_id;
  else
    update public.payment_methods set
      kind = v_kind::payment_method_kind, label = p_method->>'label',
      account_name = nullif(p_method->>'account_name',''), handle = nullif(p_method->>'handle',''),
      instructions = nullif(p_method->>'instructions',''),
      is_active = coalesce((p_method->>'active')::boolean, is_active),
      sort_order = coalesce(nullif(p_method->>'sort_order','')::int, sort_order),
      account_number = nullif(p_method->>'account_number',''), iban = nullif(p_method->>'iban',''),
      bank_name = nullif(p_method->>'bank_name',''), swift = nullif(p_method->>'swift',''),
      fawry_code = nullif(p_method->>'fawry_code',''), updated_at = now()
    where id = v_id and business_id = v_biz;
    if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.book_console_method_del(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_used int;
begin
  v_biz := public.book_ctx(p_slug);
  select count(*) into v_used from public.bookings k where k.business_id = v_biz and k.payment_mode = p_id::text;
  delete from public.payment_methods where id = p_id and business_id = v_biz;
  return jsonb_build_object('ok', true);
end $$;

-- Kashier / Paymob: keys are saved here, verified against the provider's own API,
-- and the gateway only counts as available while the last check passed.
create or replace function public.book_console_gateway_save(p_slug text, p_provider text, p_mode text, p_fields jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_url text; v_body jsonb; v_headers jsonb; v_req bigint; v_clean jsonb; v_old jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  if p_provider not in ('kashier','paymob') then return jsonb_build_object('ok', false, 'error', 'provider'); end if;
  p_mode := case when p_mode = 'live' then 'live' else 'test' end;

  select config into v_old from public.book_gateways where business_id = v_biz and provider = p_provider;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_clean
    from jsonb_each_text(coalesce(p_fields, '{}'::jsonb))
   where value is not null and value <> '' and value <> '••••';
  v_clean := coalesce(v_old, '{}'::jsonb) || v_clean;

  if p_provider = 'paymob' then
    if coalesce(v_clean->>'secret_key','') = '' or coalesce(v_clean->>'public_key','') = '' or coalesce(v_clean->>'integration_id','') = '' then
      return jsonb_build_object('ok', false, 'error', 'missing', 'need', jsonb_build_array('secret_key','public_key','integration_id'));
    end if;
    v_url := 'https://accept.paymob.com/v1/intention/';
    v_body := jsonb_build_object(
      'amount', 100,
      'currency', 'EGP',
      'payment_methods', jsonb_build_array((v_clean->>'integration_id')::int),
      'items', jsonb_build_array(jsonb_build_object('name','تحقق من المفاتيح','amount',100,'quantity',1)),
      'billing_data', jsonb_build_object('first_name','Check','last_name','-','phone_number','01000000000','email','check@sahlahaly.com','country','EG'),
      'special_reference', 'verify-' || replace(gen_random_uuid()::text,'-',''),
      'expiration', 600);
    v_headers := jsonb_build_object('Content-Type','application/json','Authorization', 'Token ' || (v_clean->>'secret_key'));
  else
    if coalesce(v_clean->>'merchant_id','') = '' or coalesce(v_clean->>'api_key','') = '' or coalesce(v_clean->>'secret','') = '' then
      return jsonb_build_object('ok', false, 'error', 'missing', 'need', jsonb_build_array('merchant_id','api_key','secret'));
    end if;
    v_url := case when p_mode = 'live' then 'https://api.kashier.io/v3/payment/sessions' else 'https://test-api.kashier.io/v3/payment/sessions' end;
    v_body := jsonb_build_object(
      'merchantId', v_clean->>'merchant_id',
      'amount', '1.00', 'currency', 'EGP',
      'order', 'verify-' || replace(gen_random_uuid()::text, '-', ''),
      'merchantRedirect', 'https://sahlahaly.com/book/console/',
      'paymentType', 'credit', 'display', 'en', 'type', 'one-time',
      'maxFailureAttempts', 1,
      'expireAt', to_char(now() + interval '10 minutes', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'allowedMethods', 'card');
    v_headers := jsonb_build_object('Content-Type','application/json',
      'Authorization', v_clean->>'secret', 'api-key', v_clean->>'api_key');
  end if;

  insert into public.book_gateways (business_id, provider, mode, config, merchant_label, status, checked_at, last_error)
  values (v_biz, p_provider, p_mode, v_clean, coalesce(v_clean->>'merchant_id', v_clean->>'integration_id', v_clean->>'label'), 'checking', null, null)
  on conflict (business_id, provider) do update
     set mode = excluded.mode, config = excluded.config, merchant_label = excluded.merchant_label,
         status = 'checking', last_error = null, updated_at = now();

  select net.http_post(url := v_url, body := v_body, headers := v_headers, timeout_milliseconds := 15000) into v_req;
  update public.book_gateways set check_request_id = v_req where business_id = v_biz and provider = p_provider;
  return jsonb_build_object('ok', true, 'status', 'checking', 'request_id', v_req);
end $$;

create or replace function public.book_console_gateway_check(p_slug text, p_provider text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_req bigint; v_code int; v_body text; v_status text; v_msg text;
begin
  v_biz := public.book_ctx(p_slug);
  select check_request_id into v_req from public.book_gateways where business_id = v_biz and provider = p_provider;
  if v_req is null then return jsonb_build_object('ok', true, 'status', 'unverified'); end if;
  select status_code, left(coalesce(content,''), 400) into v_code, v_body
    from net._http_response where id = v_req;
  if v_code is null then
    update public.book_gateways set status = 'checking' where business_id = v_biz and provider = p_provider;
    return jsonb_build_object('ok', true, 'status', 'checking');
  end if;
  if v_code in (200,201) then
    v_status := 'verified'; v_msg := null;
  elsif v_code in (400,401,403) then
    v_status := 'error';
    v_msg := case when p_provider = 'kashier' then 'كاشير رفضت المفاتيح دي. راجع الـ merchant ID والـ API key والـ secret.' else 'بايموب رفضت الـ secret key أو الـ integration ID.' end;
  else
    v_status := 'error'; v_msg := 'الرد من ' || p_provider || ' كان ' || v_code;
  end if;
  update public.book_gateways set status = v_status, checked_at = now(), last_error = v_msg, updated_at = now()
   where business_id = v_biz and provider = p_provider;
  return jsonb_build_object('ok', true, 'status', v_status, 'code', v_code, 'error', v_msg);
end $$;

create or replace function public.book_console_gateway_off(p_slug text, p_provider text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := public.book_ctx(p_slug);
  update public.book_gateways set status = 'off', config = '{}'::jsonb, merchant_label = null, updated_at = now()
   where business_id = v_biz and provider = p_provider;
  return jsonb_build_object('ok', true);
end $$;

-- analytics
create or replace function public.book_console_analytics(p_slug text, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; v_days int; v_from date; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  v_days := greatest(7, least(coalesce(p_days,30), 365));
  v_from := (now() at time zone v_tz)::date - (v_days - 1);
  select jsonb_build_object('ok', true, 'days', v_days,
    'kpis', jsonb_build_object(
      'bookings', (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text <> 'cancelled'),
      'revenue', (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date >= v_from),
      'booked', (select coalesce(sum(k.total_amount),0) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text <> 'cancelled'),
      'avg_ticket', (select coalesce(round(avg(k.total_amount)),0) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text in ('confirmed','completed')),
      'cancelled', (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text in ('cancelled','rejected')),
      'no_show', (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status = 'no_show'),
      'new_customers', (select count(*) from public.customers c where c.business_id = v_biz and (c.created_at at time zone v_tz)::date >= v_from),
      'repeat_customers', (select count(*) from public.customers c where c.business_id = v_biz and c.bookings_count > 1),
      'customers', (select count(*) from public.customers c where c.business_id = v_biz)),
    'series', coalesce((select jsonb_agg(jsonb_build_object('d', d::text, 'count', c, 'money', m, 'booked', bm, 'cancelled', x) order by d) from (
        select g.d::date as d,
          (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = g.d::date and k.status::text <> 'cancelled') as c,
          (select coalesce(sum(p.amount),0) from public.payments p where p.business_id = v_biz and p.state = 'verified' and (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date = g.d::date) as m,
          (select coalesce(sum(k.total_amount),0) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = g.d::date and k.status::text <> 'cancelled') as bm,
          (select count(*) from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date = g.d::date and k.status::text in ('cancelled','rejected')) as x
        from generate_series(v_from, (now() at time zone v_tz)::date, interval '1 day') g(d)) t), '[]'::jsonb),
    'status_split', coalesce((select jsonb_agg(jsonb_build_object('status', s, 'count', n) order by n desc) from (
        select k.status::text as s, count(*) as n from public.bookings k
         where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from group by 1) t), '[]'::jsonb),
    'top_services', coalesce((select jsonb_agg(jsonb_build_object('name', n, 'count', c, 'money', m) order by m desc) from (
        select coalesce(nullif(s.name_ar,''), s.name, 'خدمة') as n, count(*) as c, coalesce(sum(k.total_amount),0) as m
          from public.bookings k left join public.services s on s.id = k.service_id
         where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text <> 'cancelled'
         group by 1 order by 3 desc limit 6) t), '[]'::jsonb),
    'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'count', c) order by dow) from (
        select extract(dow from (k.starts_at at time zone v_tz))::int as dow, count(*) as c
          from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text <> 'cancelled'
         group by 1) t), '[]'::jsonb),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('h', h, 'count', c) order by h) from (
        select extract(hour from (k.starts_at at time zone v_tz))::int as h, count(*) as c
          from public.bookings k where k.business_id = v_biz and (k.starts_at at time zone v_tz)::date >= v_from and k.status::text <> 'cancelled'
         group by 1) t), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- invoice: a real document, numbered once, printable on A4
create or replace function public.book_console_invoice(p_slug text, p_booking uuid, p_issue boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; v_prefix text; v_next int; v_num text;
        v_inv_id uuid; v_inv_number text; v_inv_issued timestamptz; out jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  select i.id, i.number, i.issued_at into v_inv_id, v_inv_number, v_inv_issued
    from public.invoices i
   where i.booking_id = p_booking and i.business_id = v_biz
   order by i.created_at desc limit 1;

  if v_inv_id is null and coalesce(p_issue, false) then
    select coalesce(nullif(invoice_prefix,''), 'INV-') into v_prefix
      from public.business_settings where business_id = v_biz;
    v_prefix := coalesce(v_prefix, 'INV-');
    update public.business_settings set invoice_next_number = coalesce(invoice_next_number, 1) + 1
     where business_id = v_biz returning invoice_next_number - 1 into v_next;
    v_next := coalesce(v_next, 1);
    v_num := v_prefix || to_char(now() at time zone v_tz, 'YYYY') || '-' || lpad(v_next::text, 4, '0');
    insert into public.invoices (business_id, booking_id, number, issued_at, subtotal, tax_amount, total, currency)
    select v_biz, p_booking, v_num, now(), k.subtotal, k.tax_amount, k.total_amount, k.currency
      from public.bookings k where k.id = p_booking and k.business_id = v_biz
    returning id, number, issued_at into v_inv_id, v_inv_number, v_inv_issued;
  end if;

  select jsonb_build_object('ok', true,
    'number', coalesce(v_inv_number, 'مسودة'),
    'issued_at', coalesce(v_inv_issued, now()),
    'booking', jsonb_build_object(
      'reference', k.reference, 'starts_at', k.starts_at, 'status', k.status::text,
      'subtotal', k.subtotal, 'discount', k.discount_amount, 'tax', k.tax_amount,
      'total', k.total_amount, 'paid', k.paid_amount,
      'due', greatest(k.total_amount - k.paid_amount, 0),
      'currency', k.currency, 'notes', k.customer_notes),
    'business', jsonb_build_object(
      'name', coalesce(nullif(b.name_ar,''), b.name), 'phone', b.phone, 'email', b.email,
      'address', b.address_line, 'city', b.city, 'logo', b.logo_url, 'brand', b.brand_color, 'currency', b.currency),
    'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email),
    'service', jsonb_build_object('name', coalesce(nullif(s.name_ar,''), s.name), 'min', s.duration_min, 'price', s.price),
    'terms', coalesce(st.invoice_terms_ar, 'الإلغاء متاح قبل الموعد بـ ' || coalesce(st.cancellation_window_hours, 24) || ' ساعة.'),
    'footer', st.invoice_footer_ar,
    'settings', jsonb_build_object('window', st.cancellation_window_hours, 'show_tax', st.invoice_show_tax),
    'paid_via', (select p.method::text from public.payments p
                  where p.booking_id = k.id and p.state = 'verified'
                  order by coalesce(p.paid_at, p.created_at) desc limit 1),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'amount', p.amount, 'method', p.method::text, 'state', p.state::text,
        'paid_at', coalesce(p.paid_at, p.created_at)) order by coalesce(p.paid_at, p.created_at))
      from public.payments p where p.booking_id = k.id), '[]'::jsonb),
    'timezone', v_tz)
  into out
  from public.bookings k
  join public.businesses b on b.id = k.business_id
  left join public.customers c on c.id = k.customer_id
  left join public.services s on s.id = k.service_id
  left join public.business_settings st on st.business_id = k.business_id
  where k.id = p_booking and k.business_id = v_biz;

  return coalesce(out, jsonb_build_object('ok', false, 'error', 'notfound'));
end $$;

-- settings
create or replace function public.book_console_settings_save(p_slug text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := public.book_ctx(p_slug);
  update public.businesses set
    name_ar = coalesce(nullif(p_data->>'name',''), name_ar),
    phone = nullif(p_data->>'phone',''),
    email = nullif(p_data->>'email',''),
    address_line = nullif(p_data->>'address',''),
    city = nullif(p_data->>'city',''),
    brand_color = coalesce(nullif(p_data->>'brand',''), brand_color),
    logo_url = nullif(p_data->>'logo',''),
    updated_at = now()
  where id = v_biz;
  insert into public.business_settings (business_id) values (v_biz) on conflict (business_id) do nothing;
  update public.business_settings set
    cancellation_window_hours = coalesce(nullif(p_data->>'window','')::int, cancellation_window_hours),
    requires_approval = coalesce((p_data->>'approval')::boolean, requires_approval),
    min_notice_min = coalesce(nullif(p_data->>'min_notice','')::int, min_notice_min),
    max_advance_days = coalesce(nullif(p_data->>'max_advance','')::int, max_advance_days),
    slot_interval_min = coalesce(nullif(p_data->>'interval','')::int, slot_interval_min),
    deposit_percent = coalesce(nullif(p_data->>'deposit','')::numeric, deposit_percent),
    tax_rate = coalesce(nullif(p_data->>'tax','')::numeric, tax_rate),
    invoice_prefix = coalesce(nullif(p_data->>'invoice_prefix',''), invoice_prefix),
    invoice_terms_ar = nullif(p_data->>'invoice_terms',''),
    invoice_footer_ar = nullif(p_data->>'invoice_footer',''),
    updated_at = now()
  where business_id = v_biz;
  return jsonb_build_object('ok', true);
end $$;

-- grants: authenticated only, never anon
do $$
declare f text;
begin
  for f in
    select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'book\_console\_%' or (n.nspname='public' and p.proname in ('book_me','book_ctx','book_tz'))
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- plans
-- The three plans a business can buy. Prices live in a table, not in the page,
-- so changing a price later is one row and no code.
create table if not exists public.book_plans (
  code text primary key,
  name_ar text not null,
  tagline_ar text,
  price_egp numeric(10,2) not null check (price_egp >= 0),
  period_ar text not null default 'شهر',
  features_ar jsonb not null default '[]'::jsonb,
  recommended boolean not null default false,
  available boolean not null default true,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);
revoke all on public.book_plans from public, anon, authenticated;

insert into public.book_plans (code, name_ar, tagline_ar, price_egp, features_ar, recommended, available, sort) values
  ('basic', 'البداية', 'لبيزنس لسه بيبدأ يستقبل حجوزات', 249,
   '["صفحة حجز باسم بيزنسك ولينك تبعته للعملاء","كود حجز لكل عميل","إثباتات تحويل ومراجعتها","فاتورة مطبوعة لكل حجز"]'::jsonb,
   false, true, 1),
  ('growth', 'النمو', 'لبيزنس بيشتغل كل يوم وعايز يشوف أرقامه', 449,
   '["كل حاجة في البداية","صور للخدمات (لغاية ٦ صور لكل خدمة)","تحليلات: الإيراد والحجوزات وأكثر الخدمات وأوقات الذروة","مقدم على الحجز","أكتر من طريقة دفع (إنستاباي، فودافون كاش، تحويل بنكي، كاش)"]'::jsonb,
   true, true, 2),
  ('pro', 'البرو', 'لبيزنس عايز يقبض أونلاين', 799,
   '["كل حاجة في النمو","الدفع بالكارد أونلاين عن طريق كاشير أو بايموب","تحصيل المبلغ من الكونسول","تقارير ٩٠ يوم"]'::jsonb,
   false, true, 3)
on conflict (code) do nothing;

create or replace function public.book_console_plans(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_cur text;
begin
  v_biz := public.book_ctx(p_slug);
  select coalesce((select p.code from public.book_plans p
                    where p.price_egp = s.price order by p.sort limit 1), 'basic')
    into v_cur
    from public.subscriptions s
   where s.business_id = v_biz and s.closed_at is null
   order by s.created_at desc limit 1;
  return jsonb_build_object(
    'ok', true,
    'current', coalesce(v_cur, 'basic'),
    'plans', coalesce((select jsonb_agg(jsonb_build_object(
        'code', p.code, 'name', p.name_ar, 'tagline', p.tagline_ar,
        'price', p.price_egp, 'period', p.period_ar, 'features', p.features_ar,
        'recommended', p.recommended, 'available', p.available) order by p.sort)
      from public.book_plans p), '[]'::jsonb));
end $$;
grant execute on function public.book_console_plans(text) to authenticated;

-- a business asking for a plan; the request lands here, nothing is charged
create table if not exists public.book_plan_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  plan_code text not null references public.book_plans(code),
  requested_by uuid,
  note text,
  created_at timestamptz not null default now()
);
revoke all on public.book_plan_requests from public, anon, authenticated;

create or replace function public.book_console_plan_request(p_slug text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_uid uuid; v_name text;
begin
  v_biz := public.book_ctx(p_slug);
  v_uid := public.book_me();
  select name_ar into v_name from public.book_plans where code = p_code and available;
  if v_name is null then return jsonb_build_object('ok', false, 'error', 'plan'); end if;
  insert into public.book_plan_requests (business_id, plan_code, requested_by)
  values (v_biz, p_code, v_uid);
  return jsonb_build_object('ok', true, 'plan', v_name);
end $$;
grant execute on function public.book_console_plan_request(text, text) to authenticated;
