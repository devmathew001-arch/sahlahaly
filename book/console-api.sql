-- Sahlahaly booking console API. A business is opened with its owner key
-- (book_owner_keys.key_hash). Every function checks it before returning anything.

create table if not exists public.book_owner_keys (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  key_hash text not null,
  created_at timestamptz not null default now()
);

create or replace function public.book_owner_ok(p_slug text, p_key text)
returns uuid language sql security definer set search_path = public, pg_temp as $$
  select b.id from businesses b
  join book_owner_keys k on k.business_id = b.id
  where b.slug = p_slug and k.key_hash = encode(digest(coalesce(p_key,''), 'sha256'), 'hex')
  limit 1;
$$;

create or replace function public.book_console_overview(p_slug text, p_key text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; out jsonb;
begin
  v_biz := book_owner_ok(p_slug, p_key);
  if v_biz is null then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select jsonb_build_object('ok', true,
    'business', (select jsonb_build_object('name', coalesce(nullif(name_ar,''),name), 'slug', slug, 'currency', currency)
                 from businesses where id = v_biz),
    'tiles', jsonb_build_object(
      'today', (select count(*) from bookings where business_id = v_biz and starts_at::date = (now() at time zone 'Africa/Cairo')::date and status <> 'cancelled'),
      'week', (select count(*) from bookings where business_id = v_biz and starts_at >= now() - interval '7 days' and status <> 'cancelled'),
      'pending', (select count(*) from bookings where business_id = v_biz and status = 'pending'),
      'revenue', (select coalesce(sum(total_amount),0) from bookings where business_id = v_biz and status in ('confirmed','completed') and starts_at >= now() - interval '30 days'),
      'proofs', (select count(*) from booking_payment_proofs where business_id = v_biz and state = 'pending'),
      'customers', (select count(*) from customers where business_id = v_biz)
    ),
    'upcoming', coalesce((select jsonb_agg(x order by x->>'starts_at') from (
        select jsonb_build_object('reference', k.reference, 'starts_at', k.starts_at, 'status', k.status::text,
               'service', coalesce(nullif(s.name_ar,''), s.name), 'customer', c.name, 'total', k.total_amount,
               'due_now', k.due_now, 'paid', k.paid_amount) as x
        from bookings k left join services s on s.id = k.service_id left join customers c on c.id = k.customer_id
        where k.business_id = v_biz and k.starts_at >= now() - interval '1 day' and k.status in ('pending','confirmed')
        order by k.starts_at limit 8) t), '[]'::jsonb)
  ) into out;
  return out;
end $$;

create or replace function public.book_console_payments(p_slug text, p_key text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := book_owner_ok(p_slug, p_key);
  if v_biz is null then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  return jsonb_build_object('ok', true,
    'proofs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', pr.id, 'booking', k.reference, 'customer', c.name, 'amount', k.due_now,
        'method', pr.method_label, 'from_name', pr.from_name, 'from_phone', pr.from_phone,
        'transferred_at', pr.transferred_at, 'state', pr.state, 'mime', pr.mime_type,
        'bytes', pr.byte_size) order by pr.created_at desc)
      from booking_payment_proofs pr
      left join bookings k on k.id = pr.booking_id
      left join customers c on c.id = k.customer_id
      where pr.business_id = v_biz), '[]'::jsonb),
    'methods', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind::text, 'label', m.label, 'active', m.is_active,
        'handle', m.handle, 'account', m.account_name) order by m.sort_order)
      from payment_methods m where m.business_id = v_biz), '[]'::jsonb),
    'gateways', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'provider', g.provider, 'label', g.label, 'active', g.is_active,
        'verified_at', g.verified_at) order by g.provider)
      from book_gateways g where g.business_id = v_biz), '[]'::jsonb)
  );
end $$;

create or replace function public.book_console_services(p_slug text, p_key text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := book_owner_ok(p_slug, p_key);
  if v_biz is null then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  return jsonb_build_object('ok', true,
    'services', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', coalesce(nullif(s.name_ar,''), s.name), 'desc', s.description,
        'min', s.duration_min, 'price', s.price, 'capacity', s.capacity,
        'mode', s.payment_mode::text, 'deposit', s.deposit_amount, 'active', s.is_active,
        'photos', coalesce((select jsonb_agg(m.id order by m.sort_order)
                            from media m where m.business_id = v_biz and m.owner_type = 'service' and m.owner_id = s.id), '[]'::jsonb))
      order by s.name_ar nulls last, s.name)
      from services s where s.business_id = v_biz), '[]'::jsonb)
  );
end $$;

create or replace function public.book_console_service_photo(p_slug text, p_key text, p_service uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_mime text; v_data bytea;
begin
  v_biz := book_owner_ok(p_slug, p_key);
  if v_biz is null then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select mime_type, data into v_mime, v_data from media
   where business_id = v_biz and owner_type = 'service' and owner_id = p_service
   order by sort_order limit 1;
  if v_data is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  return jsonb_build_object('ok', true, 'mime', v_mime, 'b64', encode(v_data, 'base64'));
end $$;

create or replace function public.book_console_photo_add(p_slug text, p_key text, p_service uuid, p_mime text, p_b64 text, p_cover boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_bytes bytea; v_n int; v_id uuid;
begin
  v_biz := book_owner_ok(p_slug, p_key);
  if v_biz is null then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if not exists (select 1 from services where id = p_service and business_id = v_biz) then
    return jsonb_build_object('ok', false, 'error', 'service');
  end if;
  v_bytes := decode(coalesce(p_b64,''), 'base64');
  if octet_length(v_bytes) = 0 then return jsonb_build_object('ok', false, 'error', 'file'); end if;
  if octet_length(v_bytes) > 6 * 1024 * 1024 then return jsonb_build_object('ok', false, 'error', 'too_big'); end if;
  select count(*) into v_n from media where business_id = v_biz and owner_type = 'service' and owner_id = p_service;
  insert into media (business_id, owner_type, owner_id, mime_type, byte_size, data, sort_order, is_cover)
  values (v_biz, 'service', p_service, coalesce(p_mime,'image/jpeg'), octet_length(v_bytes), v_bytes,
          case when p_cover then -1 else v_n end, coalesce(p_cover,false))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'count', v_n + 1);
end $$;

revoke all on function public.book_console_overview(text, text) from public;
revoke all on function public.book_console_payments(text, text) from public;
revoke all on function public.book_console_services(text, text) from public;
revoke all on function public.book_console_service_photo(text, text, uuid) from public;
revoke all on function public.book_console_photo_add(text, text, uuid, text, text, boolean) from public;
grant execute on function public.book_console_overview(text, text) to anon, authenticated;
grant execute on function public.book_console_payments(text, text) to anon, authenticated;
grant execute on function public.book_console_services(text, text) to anon, authenticated;
grant execute on function public.book_console_service_photo(text, text, uuid) to anon, authenticated;
grant execute on function public.book_console_photo_add(text, text, uuid, text, text, boolean) to anon, authenticated;
