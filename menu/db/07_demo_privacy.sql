-- Sahlahaly Menu — demo sandbox, second pass: masked reads, own-order writes
-- Run against schema menu. Idempotent. Touches no real restaurant.

-- ---------------------------------------------------------------- 1. tokens
-- every order placed on a demo restaurant carries a token the browser that placed
-- it keeps; only that browser may move the order's status afterwards
alter table menu.orders add column if not exists demo_token text;

create or replace function menu.set_demo_token() returns trigger
language plpgsql security definer set search_path = menu, public, extensions as $$
begin
  if new.demo_token is null and exists (select 1 from menu.restaurants r where r.id = new.restaurant_id and r.is_demo) then
    new.demo_token := encode(gen_random_bytes(16), 'hex');
  end if;
  return new;
end $$;

drop trigger if exists orders_demo_token on menu.orders;
create trigger orders_demo_token before insert on menu.orders
for each row execute function menu.set_demo_token();

-- ------------------------------------------------------------- 2. masking
create or replace function menu.demo_mask_name(p text) returns text
language sql immutable as $$
  select case
    when coalesce(btrim(p), '') = '' then null
    else split_part(btrim(p), ' ', 1)
  end
$$;

create or replace function menu.demo_mask_phone(p text) returns text
language sql immutable as $$
  select case
    when coalesce(btrim(p), '') = '' then null
    when length(regexp_replace(p, '\D', '', 'g')) >= 6
      then left(regexp_replace(p, '\D', '', 'g'), 3) || '•••' || right(regexp_replace(p, '\D', '', 'g'), 3)
    else '•••'
  end
$$;

-- ------------------------------------------------- 3. no direct anonymous access
drop policy if exists orders_demo_read on menu.orders;
drop policy if exists orders_demo_update on menu.orders;
drop policy if exists order_items_demo_read on menu.order_items;
drop policy if exists notifications_demo_read on menu.notifications;
drop policy if exists notifications_demo_update on menu.notifications;

revoke all on menu.orders from anon;
revoke all on menu.order_items from anon;
revoke all on menu.notifications from anon;

-- ------------------------------------------------------- 4. masked read RPCs
create or replace function menu.demo_orders(p_token text default null) returns jsonb
language plpgsql stable security definer set search_path = menu, public as $$
declare out jsonb;
begin
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into out from (
    select jsonb_build_object(
      'id', o.id,
      'number', o.number,
      'type', o.type,
      'status', o.status,
      'table_label', o.table_label,
      'customer_name', menu.demo_mask_name(o.customer_name),
      'customer_phone', menu.demo_mask_phone(o.customer_phone),
      'subtotal', o.subtotal,
      'delivery_fee', o.delivery_fee,
      'tax', o.tax,
      'total', o.total,
      'cancel_reason', o.cancel_reason,
      'created_at', o.created_at,
      'updated_at', o.updated_at,
      'mine', (p_token is not null and o.demo_token = p_token),
      'item_count', (select coalesce(sum(i.qty), 0) from menu.order_items i where i.order_id = o.id)
    ) as x
    from menu.orders o
    where menu.is_demo_restaurant(o.restaurant_id)
    order by o.created_at desc
    limit 200
  ) s;
  return out;
end $$;

create or replace function menu.demo_order_items() returns jsonb
language plpgsql stable security definer set search_path = menu, public as $$
declare out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'order_id', i.order_id, 'name_ar', i.name_ar, 'name_en', i.name_en,
      'qty', i.qty, 'unit_price', i.unit_price, 'line_total', i.line_total, 'options', i.options
    )), '[]'::jsonb) into out
  from menu.order_items i
  join menu.orders o on o.id = i.order_id
  where menu.is_demo_restaurant(o.restaurant_id);
  return out;
end $$;

create or replace function menu.demo_notifications() returns jsonb
language plpgsql stable security definer set search_path = menu, public as $$
declare out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', n.id,
      'kind', n.kind,
      'title', n.title,
      'body', case when position('—' in coalesce(n.body, '')) > 0
                   then 'عميل — ' || split_part(n.body, '—', 2)
                   else n.body end,
      'is_read', n.is_read,
      'created_at', n.created_at
    ) order by n.created_at desc), '[]'::jsonb) into out
  from menu.notifications n
  where menu.is_demo_restaurant(n.restaurant_id);
  return out;
end $$;

-- ------------------------------------------------------- 5. scoped writes
create or replace function menu.demo_order_status(p_order uuid, p_token text, p_status text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = menu, public as $$
declare o menu.orders;
begin
  select * into o from menu.orders where id = p_order;
  if o.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not menu.is_demo_restaurant(o.restaurant_id) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_token is null or o.demo_token is null or o.demo_token <> p_token then
    return jsonb_build_object('ok', false, 'error', 'not_yours');
  end if;
  if p_status not in ('new', 'preparing', 'ready', 'completed', 'cancelled') then
    return jsonb_build_object('ok', false, 'error', 'bad_status');
  end if;
  if p_status = 'cancelled' and length(coalesce(btrim(p_reason), '')) < 3 then
    return jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;
  update menu.orders
     set status = p_status::menu.order_status,
         cancel_reason = case when p_status = 'cancelled' then btrim(p_reason) else null end
   where id = p_order;
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

create or replace function menu.demo_notifications_read() returns jsonb
language plpgsql security definer set search_path = menu, public as $$
begin
  update menu.notifications n set is_read = true
   where n.is_read = false and menu.is_demo_restaurant(n.restaurant_id);
  return jsonb_build_object('ok', true);
end $$;

grant execute on function menu.demo_orders(text) to anon, authenticated;
grant execute on function menu.demo_order_items() to anon, authenticated;
grant execute on function menu.demo_notifications() to anon, authenticated;
grant execute on function menu.demo_order_status(uuid, text, text, text) to anon, authenticated;
grant execute on function menu.demo_notifications_read() to anon, authenticated;
