/* Sahlahaly Menu — المخازن (inventory)
   Premium feature. Items carry a unit, a quantity and a minimum level, and every
   stock in / stock out is logged so the count can be explained later. Not tied
   to dishes or recipes yet: that is a bigger job and was not asked for.

   Gating: the premium plan carries the 'inventory' feature, and the dashboard
   only shows the tab when the restaurant's plan has it (no teaser, no lock). */

create table if not exists menu.inventory_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  name_ar text not null,
  name_en text,
  unit text not null default 'قطعة',
  qty numeric(12,3) not null default 0,
  min_qty numeric(12,3) not null default 0,
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_items_rest_idx on menu.inventory_items(restaurant_id, name_ar);

create table if not exists menu.inventory_moves (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references menu.restaurants(id) on delete cascade,
  item_id uuid not null references menu.inventory_items(id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  qty numeric(12,3) not null check (qty > 0),
  note text,
  actor uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists inventory_moves_item_idx on menu.inventory_moves(item_id, created_at desc);

alter table menu.inventory_items enable row level security;
alter table menu.inventory_moves enable row level security;

drop policy if exists inventory_items_read on menu.inventory_items;
create policy inventory_items_read on menu.inventory_items for select
  using (menu.is_member(restaurant_id) or menu.is_super_admin());

drop policy if exists inventory_items_write on menu.inventory_items;
create policy inventory_items_write on menu.inventory_items for all
  using (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin());

drop policy if exists inventory_moves_read on menu.inventory_moves;
create policy inventory_moves_read on menu.inventory_moves for select
  using (menu.is_member(restaurant_id) or menu.is_super_admin());

drop policy if exists inventory_moves_write on menu.inventory_moves;
create policy inventory_moves_write on menu.inventory_moves for all
  using (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin())
  with check (menu.has_role(restaurant_id, array['owner','manager','cashier','staff']) or menu.is_super_admin());

/* one call moves stock and writes the log line together, so the count and the
   history can never disagree */
create or replace function menu.inventory_move(p_item uuid, p_kind text, p_qty numeric, p_note text default null)
returns menu.inventory_items
language plpgsql security definer set search_path = menu, public as $$
declare
  it menu.inventory_items;
  r uuid;
  nm text;
begin
  select restaurant_id into r from menu.inventory_items where id = p_item;
  if r is null then raise exception 'item_not_found'; end if;
  if not (menu.has_role(r, array['owner','manager','cashier','staff']) or menu.is_super_admin()) then
    raise exception 'not_allowed';
  end if;
  if p_kind not in ('in', 'out') then raise exception 'bad_kind'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'bad_qty'; end if;

  update menu.inventory_items
     set qty = qty + case when p_kind = 'in' then p_qty else -p_qty end,
         updated_at = now()
   where id = p_item
   returning * into it;

  select coalesce(m.display_name, m.email) into nm
    from menu.members m
   where m.restaurant_id = r and m.user_id = auth.uid()
   limit 1;

  insert into menu.inventory_moves (restaurant_id, item_id, kind, qty, note, actor, actor_name)
  values (r, p_item, p_kind, p_qty, p_note, auth.uid(), nm);

  return it;
end $$;
grant execute on function menu.inventory_move(uuid, text, numeric, text) to authenticated;

/* premium carries it */
update menu.plans
   set features = features || '"inventory"'::jsonb
 where code = 'premium'
   and not (features @> '"inventory"'::jsonb);
