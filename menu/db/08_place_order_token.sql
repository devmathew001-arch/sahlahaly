-- Sahlahaly Menu — place_order hands the browser its demo token
-- Run against schema menu. Idempotent.

create or replace function menu.place_order(p_slug text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = menu, public, extensions as $$
declare r menu.restaurants; s jsonb; o menu.orders; it jsonb; p menu.products; v_qty int;
        v_sub numeric := 0; v_disc numeric := 0; v_tax numeric := 0; v_fee numeric := 0; v_total numeric := 0;
        v_unit numeric; v_line numeric; v_opts jsonb; v_offer menu.offers; c menu.customers; card menu.loyalty_cards;
        v_pts int := 0; v_stamps int := 0; ls menu.loyalty_settings; camp menu.stamp_campaigns; v_goal int;
        v_otype menu.order_type; v_tbl menu.dining_tables; v_num int;
begin
  select * into r from menu.restaurants where slug = p_slug and is_active;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  s := coalesce(r.settings, '{}'::jsonb);

  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_array_length(p_payload->'items') = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty_cart');
  end if;
  v_otype := coalesce((p_payload->>'type')::menu.order_type, 'dine_in');

  if coalesce(p_payload->>'table_token','') <> '' then
    select * into v_tbl from menu.dining_tables where restaurant_id = r.id and qr_token = p_payload->>'table_token';
  end if;

  -- validate items + price them server side
  for it in select * from jsonb_array_elements(p_payload->'items') loop
    v_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    select * into p from menu.products where id = (it->>'product_id')::uuid and restaurant_id = r.id;
    if p.id is null then return jsonb_build_object('ok', false, 'error', 'product_not_found'); end if;
    if not p.is_available then return jsonb_build_object('ok', false, 'error', 'unavailable', 'name', p.name_ar); end if;
    v_unit := coalesce(p.compare_price, p.price);
    v_opts := coalesce(it->'options', '[]'::jsonb);
    if jsonb_typeof(v_opts) = 'array' then
      v_unit := v_unit + coalesce((
        select sum(oi.price_delta) from menu.option_items oi
         where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e) and oi.restaurant_id = r.id), 0);
    end if;
    v_line := v_unit * v_qty;
    v_sub := v_sub + v_line;
  end loop;

  if coalesce(p_payload->>'offer_code','') <> '' then
    select * into v_offer from menu.offers
     where restaurant_id = r.id and upper(code) = upper(p_payload->>'offer_code') and is_active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (usage_limit is null or used_count < usage_limit) limit 1;
    if v_offer.id is not null and v_sub >= v_offer.min_order then
      v_disc := case v_offer.kind when 'percent' then round(v_sub * v_offer.value / 100.0, 2)
                                 when 'fixed' then least(v_offer.value, v_sub) else 0 end;
      update menu.offers set used_count = used_count + 1 where id = v_offer.id;
    end if;
  end if;

  if v_otype = 'delivery' then
    v_fee := coalesce((s->'delivery'->>'fee')::numeric, 0);
  end if;
  v_tax := round(greatest(v_sub - v_disc, 0) * coalesce((s->>'tax_rate')::numeric, 0) / 100.0, 2);
  v_total := greatest(v_sub - v_disc, 0) + v_fee + v_tax;
  v_num := menu.next_order_number(r.id);

  insert into menu.orders (restaurant_id, number, type, status, table_id, table_label, customer_name, customer_phone,
                           address, subtotal, discount, delivery_fee, tax, total, notes, source, created_by)
  values (r.id, v_num, v_otype, 'new', v_tbl.id, v_tbl.label,
          nullif(p_payload->'customer'->>'name',''), nullif(p_payload->'customer'->>'phone',''),
          nullif(p_payload->>'address',''), v_sub, v_disc, v_fee, v_tax, v_total,
          nullif(p_payload->>'notes',''), coalesce(nullif(p_payload->>'source',''),'qr'), auth.uid())
  returning * into o;

  for it in select * from jsonb_array_elements(p_payload->'items') loop
    v_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    select * into p from menu.products where id = (it->>'product_id')::uuid and restaurant_id = r.id;
    v_unit := coalesce(p.compare_price, p.price);
    v_opts := coalesce(it->'options', '[]'::jsonb);
    if jsonb_typeof(v_opts) = 'array' then
      v_unit := v_unit + coalesce((
        select sum(oi.price_delta) from menu.option_items oi
         where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e) and oi.restaurant_id = r.id), 0);
    end if;
    insert into menu.order_items (restaurant_id, order_id, product_id, name_ar, name_en, qty, unit_price, options, line_total, notes)
    values (r.id, o.id, p.id, p.name_ar, p.name_en, v_qty, v_unit,
            coalesce((select jsonb_agg(jsonb_build_object('name', oi.name_ar, 'price', oi.price_delta))
                      from menu.option_items oi where oi.id in (select (e.value)::uuid from jsonb_array_elements_text(v_opts) e)), '[]'::jsonb),
            v_unit * v_qty, nullif(it->>'notes',''));
  end loop;

  -- loyalty earn on the order amount when the customer is known
  select * into ls from menu.loyalty_settings where restaurant_id = r.id;
  if ls.restaurant_id is not null and ls.is_active then
    if coalesce(p_payload->>'card_token','') <> '' then
      select * into card from menu.loyalty_cards where token = p_payload->>'card_token' and restaurant_id = r.id;
      if card.id is not null then select * into c from menu.customers where id = card.customer_id; end if;
    elsif coalesce(p_payload->'customer'->>'phone','') <> '' then
      select * into c from menu.customers
       where restaurant_id = r.id and phone = regexp_replace(p_payload->'customer'->>'phone','\s|-','','g');
    end if;

    if c.id is not null then
      if ls.mode in ('points','both') then
        v_pts := floor(v_total * ls.points_per_currency)::int;
        if v_pts > 0 then
          insert into menu.point_transactions(restaurant_id, customer_id, delta, kind, reason, order_id, balance_after, idempotency_key)
          values (r.id, c.id, v_pts, 'earn', 'طلب #' || v_num, o.id, c.points + v_pts, 'order:' || o.id);
        end if;
      end if;
      if ls.mode in ('stamps','both') then
        select * into camp from menu.stamp_campaigns where restaurant_id = r.id and is_active
          and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
          order by created_at desc limit 1;
        v_goal := coalesce(camp.stamps_required, ls.stamp_goal);
        if v_goal > 0 then
          v_stamps := 1;
          insert into menu.stamp_transactions(restaurant_id, customer_id, campaign_id, delta, kind, order_id, idempotency_key)
          values (r.id, c.id, camp.id, 1, 'earn', o.id, 'order:' || o.id);
        end if;
      end if;
      update menu.customers set points = points + v_pts,
             stamps = case when v_stamps > 0 and (stamps + 1) >= v_goal then 0 else stamps + v_stamps end,
             total_spent = total_spent + v_total, visits = visits + 1, last_visit_at = now(),
             level_id = coalesce(menu.level_for(r.id, points + v_pts), level_id)
       where id = c.id;
      update menu.orders set customer_id = c.id, points_earned = v_pts, stamps_earned = v_stamps where id = o.id;
    end if;
  end if;

  insert into menu.events(restaurant_id, kind, entity_id, meta)
  values (r.id, 'order', o.id::text, jsonb_build_object('total', v_total, 'type', v_otype));
  perform menu.notify(r.id, 'order', 'طلب جديد #' || v_num, coalesce(o.customer_name, 'عميل') || ' — ' || v_total || ' ' || r.currency, 'staff',
                      jsonb_build_object('order_id', o.id));

  return jsonb_build_object('ok', true, 'order_id', o.id, 'number', v_num, 'total', v_total,
                            'points_earned', v_pts, 'stamps_earned', v_stamps,
                            'demo_token', o.demo_token);
end $$;

grant execute on function menu.place_order(text, jsonb) to anon, authenticated;
