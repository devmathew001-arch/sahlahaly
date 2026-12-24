-- Sahlahaly Menu — a repeated restaurant name gets its own link
-- Run against schema menu. Idempotent.

create or replace function menu.unique_slug(p_base text) returns text
language plpgsql stable security definer set search_path = menu, public, extensions as $$
declare s text; i int := 1; base text;
begin
  /* keep the whole link inside the 42-character rule even after a suffix */
  base := menu.slugify(p_base);
  /* an Arabic-only name slugifies to nothing: transliterate it instead of
     handing every such restaurant the same word */
  if base = 'restaurant' then base := menu.slugify(menu.slug_from_name(p_base)); end if;
  base := left(coalesce(nullif(base, ''), 'restaurant'), 36);
  s := base;
  while exists (select 1 from menu.restaurants where slug = s) loop
    i := i + 1;
    if i > 40 then
      return base || '-' || substr(md5(random()::text), 1, 5);
    end if;
    s := base || '-' || i;
  end loop;
  return s;
end $$;

create or replace function menu.signup(
  p_email text, p_password text, p_name text, p_restaurant_name text, p_slug text default null
) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions, auth as $$
declare
  v_uid uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
  v_slug text;
  v_base text;
  v_try int;
  v_rid uuid;
  v_lvl uuid;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_email');
  end if;
  if length(coalesce(p_password,'')) < 6 then
    return jsonb_build_object('ok', false, 'error', 'weak_password');
  end if;
  if coalesce(trim(p_restaurant_name),'') = '' then
    return jsonb_build_object('ok', false, 'error', 'missing_name');
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    return jsonb_build_object('ok', false, 'error', 'email_taken');
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
    jsonb_build_object('full_name', p_name), now(), now(), '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, 'email',
          jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
          now(), now(), now());

  v_base := case when coalesce(trim(p_slug),'') = '' then menu.slug_from_name(p_restaurant_name)
                 else menu.slug_from_name(p_slug) end;

  /* two restaurants with the same name must never collide: the link is settled
     here, retried if another signup took it in the same instant, and returned so
     the owner sees the link he actually got */
  for v_try in 1..8 loop
    v_slug := menu.unique_slug(v_base);
    begin
      insert into menu.restaurants (slug, name_ar, name_en, email, settings)
  values (v_slug, trim(p_restaurant_name), null, v_email,
          jsonb_build_object(
            'hours', jsonb_build_object(
               'sat', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'sun', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'mon', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'tue', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'wed', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'thu', jsonb_build_object('open','12:00','close','23:59','closed',false),
               'fri', jsonb_build_object('open','13:00','close','23:59','closed',false)),
            'order_modes', jsonb_build_object('dine_in', true, 'takeaway', true, 'delivery', false),
            'delivery', jsonb_build_object('fee', 0, 'min_order', 0, 'minutes', 40),
            'tax_rate', 0, 'service_charge', 0))
  returning id into v_rid;
      exit;
    exception when unique_violation then
      v_rid := null;
    end;
  end loop;
  if v_rid is null then
    return jsonb_build_object('ok', false, 'error', 'slug_taken');
  end if;

  insert into menu.members (restaurant_id, user_id, role, display_name, email)
  values (v_rid, v_uid, 'owner', coalesce(nullif(trim(p_name),''), split_part(v_email,'@',1)), v_email);

  insert into menu.loyalty_settings (restaurant_id) values (v_rid)
  on conflict (restaurant_id) do nothing;

  -- levels are seeded by the restaurants_seed_loyalty trigger (menu.starter_loyalty)

  perform menu.log(v_rid, 'restaurant.create', 'restaurant', v_rid::text, jsonb_build_object('slug', v_slug));
  perform menu.notify(v_rid, 'welcome', 'أهلاً بيك في سهلهالي', 'ابدأ بإضافة الأقسام والأطباق', 'owner');

  return jsonb_build_object('ok', true, 'user_id', v_uid, 'restaurant_id', v_rid, 'slug', v_slug);
end $$;

grant execute on function menu.unique_slug(text) to anon, authenticated;
grant execute on function menu.signup(text, text, text, text, text) to anon, authenticated;
