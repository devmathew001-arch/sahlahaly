-- Sahlahaly Menu — demo sandbox + cancel reason
-- Run against schema menu. Idempotent. Touches nothing belonging to a real restaurant.

-- 1. an order that is cancelled must say why
alter table menu.orders add column if not exists cancel_reason text;

-- 2. notifications were readable by anyone for every active restaurant
--    (customer names and totals inside). Staff only.
drop policy if exists notifications_read on menu.notifications;
create policy notifications_read on menu.notifications for select
  using (menu.is_member(restaurant_id) or menu.is_super_admin());

-- 3. the same public read applied to the audit log; keep it to staff too
drop policy if exists audit_logs_read on menu.audit_logs;
create policy audit_logs_read on menu.audit_logs for select
  using (menu.is_member(restaurant_id) or menu.is_super_admin());

-- 4. demo sandbox: one predicate, used by every demo policy below
create or replace function menu.is_demo_restaurant(p_restaurant uuid) returns boolean
language sql stable security definer set search_path = menu, public as $$
  select exists (select 1 from menu.restaurants r where r.id = p_restaurant and r.is_demo)
$$;
revoke all on function menu.is_demo_restaurant(uuid) from public;
grant execute on function menu.is_demo_restaurant(uuid) to anon, authenticated;

-- 5. column-level writes: a demo visitor may move an order's status and record a
--    cancel reason, and mark a notification read. Nothing else, on no other table.
revoke insert, update, delete, truncate on menu.orders from anon;
grant update (status, cancel_reason) on menu.orders to anon;

revoke insert, update, delete, truncate on menu.order_items from anon;

revoke insert, update, delete, truncate on menu.notifications from anon;
grant update (is_read) on menu.notifications to anon;

-- 6. row level: every one of those grants only reaches demo restaurants
drop policy if exists orders_demo_read on menu.orders;
create policy orders_demo_read on menu.orders for select to anon
  using (menu.is_demo_restaurant(restaurant_id));

drop policy if exists orders_demo_update on menu.orders;
create policy orders_demo_update on menu.orders for update to anon
  using (menu.is_demo_restaurant(restaurant_id))
  with check (menu.is_demo_restaurant(restaurant_id));

drop policy if exists order_items_demo_read on menu.order_items;
create policy order_items_demo_read on menu.order_items for select to anon
  using (menu.is_demo_restaurant(restaurant_id));

drop policy if exists notifications_demo_read on menu.notifications;
create policy notifications_demo_read on menu.notifications for select to anon
  using (menu.is_demo_restaurant(restaurant_id));

drop policy if exists notifications_demo_update on menu.notifications;
create policy notifications_demo_update on menu.notifications for update to anon
  using (menu.is_demo_restaurant(restaurant_id))
  with check (menu.is_demo_restaurant(restaurant_id));
