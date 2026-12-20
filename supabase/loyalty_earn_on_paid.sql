-- Loyalty earning rule — stamps from a paid order, server-side, exactly once
-- Adjusted to the live schema:
--   * stamp_transactions already carries a partial unique index
--     stamp_tx_idem_uidx (restaurant_id, idempotency_key) WHERE idempotency_key IS NOT NULL,
--     so no second guard is created and every ON CONFLICT names that pair.
--   * menu.orders.customer_id is the member link (confirmed).

alter table menu.loyalty_settings
  add column if not exists earn_on_order boolean not null default false,
  add column if not exists earn_mode     text    not null default 'per_order',
  add column if not exists earn_amount   numeric,
  add column if not exists daily_cap     int;

alter table menu.loyalty_settings
  drop constraint if exists loyalty_settings_earn_mode_check;
alter table menu.loyalty_settings
  add constraint loyalty_settings_earn_mode_check check (earn_mode in ('per_order', 'per_amount'));

create or replace function menu.loyalty_earn_on_paid()
returns trigger
language plpgsql
security definer
set search_path = menu, public
as $$
declare
  v_set    menu.loyalty_settings%rowtype;
  v_stamps int := 0;
  v_today  int := 0;
  v_rows   int := 0;
  v_earned int := 0;
  v_key    text;
begin
  if tg_op = 'UPDATE' and new.payment_status is not distinct from old.payment_status then
    return new;
  end if;
  if tg_op = 'INSERT' and new.payment_status is distinct from 'paid' then
    return new;
  end if;

  -- refund: take back exactly what this order earned
  if new.payment_status = 'refunded' then
    select coalesce(sum(delta), 0) into v_earned
      from menu.stamp_transactions
     where order_id = new.id and kind = 'earn';
    if v_earned > 0 then
      insert into menu.stamp_transactions
        (restaurant_id, customer_id, campaign_id, delta, kind, order_id, idempotency_key, created_at)
      values
        (new.restaurant_id, new.customer_id, null, -v_earned, 'adjust', new.id,
         'order-refund:' || new.id::text, now())
      on conflict (restaurant_id, idempotency_key) where idempotency_key is not null do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        update menu.customers set stamps = greatest(0, coalesce(stamps, 0) - v_earned)
         where id = new.customer_id;
      end if;
    end if;
    return new;
  end if;

  if new.payment_status <> 'paid' then return new; end if;
  if new.customer_id is null then return new; end if;

  select * into v_set from menu.loyalty_settings where restaurant_id = new.restaurant_id;
  if not found or coalesce(v_set.earn_on_order, false) is false then return new; end if;

  if v_set.earn_mode = 'per_amount' then
    if coalesce(v_set.earn_amount, 0) <= 0 then return new; end if;
    v_stamps := floor(coalesce(new.total, 0) / v_set.earn_amount);
  else
    v_stamps := 1;
  end if;
  if v_stamps <= 0 then return new; end if;

  if coalesce(v_set.daily_cap, 0) > 0 then
    select coalesce(sum(delta), 0) into v_today
      from menu.stamp_transactions
     where customer_id = new.customer_id
       and kind = 'earn'
       and created_at >= date_trunc('day', now());
    v_stamps := least(v_stamps, greatest(0, v_set.daily_cap - v_today));
    if v_stamps <= 0 then return new; end if;
  end if;

  v_key := 'order:' || new.id::text;
  insert into menu.stamp_transactions
    (restaurant_id, customer_id, campaign_id, delta, kind, order_id, idempotency_key, created_at)
  values
    (new.restaurant_id, new.customer_id, null, v_stamps, 'earn', new.id, v_key, now())
  on conflict (restaurant_id, idempotency_key) where idempotency_key is not null do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return new; end if;

  update menu.customers set stamps = coalesce(stamps, 0) + v_stamps where id = new.customer_id;
  return new;
end;
$$;

drop trigger if exists loyalty_earn_on_paid on menu.orders;
create trigger loyalty_earn_on_paid
after insert or update of payment_status on menu.orders
for each row execute function menu.loyalty_earn_on_paid();
