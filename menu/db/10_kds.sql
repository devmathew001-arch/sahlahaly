/* Sahlahaly Menu — kitchen screen link (شاشة المطبخ على جهاز تاني)
   A restaurant sets one kitchen password. The link opens only the kitchen board,
   and every byte of order data comes from a database function that refuses to
   answer without a valid session token. The page never reads orders with the
   publishable key, so the password cannot be walked past from the client.

   Shape:
     menu.kds_access     one bcrypt pin hash per restaurant, never readable back
     menu.kds_sessions   token issued on a correct pin, 30 days, revocable
     menu.kds_set_pin    owner/manager sets or changes the pin (drops old sessions)
     menu.kds_info       members: does a pin exist, when was it last changed
     menu.kds_login      anon: slug + pin -> token (or an error)
     menu.kds_feed       token -> restaurant + open orders with their lines
     menu.kds_set_status token -> move one order (accept, ready, done, cancel)
     menu.kds_logout     token -> kill that session
*/

create table if not exists menu.kds_access (
  restaurant_id uuid primary key references menu.restaurants(id) on delete cascade,
  pin_hash text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists menu.kds_sessions (
  token uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  last_seen timestamptz,
  label text
);
create index if not exists kds_sessions_rest_idx on menu.kds_sessions(restaurant_id, expires_at desc);

alter table menu.kds_access enable row level security;
alter table menu.kds_sessions enable row level security;
/* no policies on purpose: only the functions below touch these tables */

/* ------------------------------------------------ owner side: set the pin */
create or replace function menu.kds_set_pin(p_restaurant uuid, p_pin text)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
begin
  if not (menu.has_role(p_restaurant, array['owner','manager']) or menu.is_super_admin()) then
    raise exception 'not_allowed';
  end if;
  if p_pin is null or length(btrim(p_pin)) < 4 then
    raise exception 'pin_too_short';
  end if;
  insert into menu.kds_access (restaurant_id, pin_hash, updated_at, updated_by)
  values (p_restaurant, crypt(btrim(p_pin), gen_salt('bf')), now(), auth.uid())
  on conflict (restaurant_id) do update
    set pin_hash = excluded.pin_hash, updated_at = now(), updated_by = excluded.updated_by;
  /* a new password logs every device out */
  delete from menu.kds_sessions where restaurant_id = p_restaurant;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function menu.kds_set_pin(uuid, text) to authenticated;

create or replace function menu.kds_info(p_restaurant uuid)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
declare a menu.kds_access; n int;
begin
  if not (menu.is_member(p_restaurant) or menu.is_super_admin()) then
    raise exception 'not_allowed';
  end if;
  select * into a from menu.kds_access where restaurant_id = p_restaurant;
  select count(*) into n from menu.kds_sessions
   where restaurant_id = p_restaurant and expires_at > now();
  return jsonb_build_object(
    'has_pin', a.restaurant_id is not null,
    'updated_at', a.updated_at,
    'active_sessions', n
  );
end $$;
grant execute on function menu.kds_info(uuid) to authenticated;

/* --------------------------------------------- the link: pin -> a session */
create or replace function menu.kds_login(p_slug text, p_pin text)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
declare r menu.restaurants; a menu.kds_access; tok uuid; exp timestamptz;
begin
  select * into r from menu.restaurants
   where slug = lower(btrim(p_slug)) and is_active = true
   limit 1;
  if r.id is null then raise exception 'no_restaurant'; end if;
  select * into a from menu.kds_access where restaurant_id = r.id;
  if a.restaurant_id is null then raise exception 'no_pin'; end if;
  if p_pin is null or crypt(btrim(p_pin), a.pin_hash) <> a.pin_hash then
    /* slow a guesser down without locking a busy kitchen out */
    perform pg_sleep(0.5);
    raise exception 'bad_pin';
  end if;
  insert into menu.kds_sessions (restaurant_id) values (r.id)
  returning token, expires_at into tok, exp;
  return jsonb_build_object(
    'token', tok,
    'expires_at', exp,
    'restaurant', jsonb_build_object(
      'name', coalesce(r.name_ar, r.name_en),
      'currency', coalesce(r.currency, 'EGP'),
      'logo', r.logo_url,
      'accent', r.primary_color
    )
  );
end $$;
grant execute on function menu.kds_login(text, text) to anon, authenticated;

/* ------------------------------------------------ the board, by token only */
create or replace function menu.kds_feed(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
declare s menu.kds_sessions; r menu.restaurants; o jsonb;
begin
  select * into s from menu.kds_sessions where token = p_token and expires_at > now();
  if s.token is null then raise exception 'unauthorized'; end if;
  update menu.kds_sessions set last_seen = now() where token = p_token;
  select * into r from menu.restaurants where id = s.restaurant_id;

  select coalesce(jsonb_agg(x order by x->>'created_at'), '[]'::jsonb) into o from (
    select jsonb_build_object(
      'id', ord.id,
      'number', ord.number,
      'status', ord.status,
      'type', ord.type,
      'table_label', ord.table_label,
      'customer_name', ord.customer_name,
      'customer_phone', ord.customer_phone,
      'address', ord.address,
      'notes', ord.notes,
      'subtotal', ord.subtotal,
      'delivery_fee', ord.delivery_fee,
      'tax', ord.tax,
      'total', ord.total,
      'payment_method', ord.payment_method,
      'created_at', ord.created_at,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', coalesce(it.name_ar, it.name_en),
          'qty', it.qty,
          'line_total', it.line_total,
          'options', it.options,
          'notes', it.notes
        ) order by it.created_at)
        from menu.order_items it where it.order_id = ord.id
      ), '[]'::jsonb)
    ) as x
    from menu.orders ord
    where ord.restaurant_id = s.restaurant_id
      and ord.status in ('new','preparing','ready')
  ) t;

  return jsonb_build_object(
    'restaurant', jsonb_build_object('name', coalesce(r.name_ar, r.name_en), 'currency', coalesce(r.currency,'EGP'), 'accent', r.primary_color, 'logo', r.logo_url),
    'orders', o,
    'now', now()
  );
end $$;
grant execute on function menu.kds_feed(uuid) to anon, authenticated;

create or replace function menu.kds_set_status(p_token uuid, p_order uuid, p_status text, p_reason text default null)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
declare s menu.kds_sessions;
begin
  select * into s from menu.kds_sessions where token = p_token and expires_at > now();
  if s.token is null then raise exception 'unauthorized'; end if;
  if p_status not in ('preparing','ready','completed','cancelled') then raise exception 'bad_status'; end if;
  if p_status = 'cancelled' and coalesce(btrim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  update menu.orders
     set status = p_status,
         cancel_reason = case when p_status = 'cancelled' then btrim(p_reason) else cancel_reason end,
         updated_at = now()
   where id = p_order and restaurant_id = s.restaurant_id;
  if not found then raise exception 'order_not_found'; end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;
grant execute on function menu.kds_set_status(uuid, uuid, text, text) to anon, authenticated;

create or replace function menu.kds_logout(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = menu, public as $$
begin
  delete from menu.kds_sessions where token = p_token;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function menu.kds_logout(uuid) to anon, authenticated;
