create or replace function menu.staff_customer(p_restaurant uuid, p_query text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'menu', 'public', 'extensions'
as $function$
declare c menu.customers; card menu.loyalty_cards; q text := trim(coalesce(p_query,''));
begin
 if not (menu.is_member(p_restaurant) or menu.is_super_admin()) then
  return jsonb_build_object('ok', false, 'error', 'forbidden');
 end if;
 if q = '' then return jsonb_build_object('ok', false, 'error', 'empty'); end if;

 select cu.* into c from menu.customers cu
 where cu.restaurant_id = p_restaurant
 and (cu.phone = regexp_replace(q, '\s|-', '', 'g') or cu.membership_no = q
 or cu.id::text = q
 or exists (select 1 from menu.loyalty_cards lc where lc.customer_id = cu.id and lc.token = q))
 limit 1;
 if c.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

 select * into card from menu.loyalty_cards where customer_id = c.id;
 return jsonb_build_object(
 'ok', true, 'customer', to_jsonb(c), 'card', to_jsonb(card),
 'level', (select to_jsonb(l) from menu.levels l where l.id = c.level_id),
 'points_history', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc)
 from (select * from menu.point_transactions where customer_id = c.id order by created_at desc limit 10) t), '[]'::jsonb),
 'stamps_history', coalesce((select jsonb_agg(jsonb_build_object('delta',t.delta,'kind',t.kind,'created_at',t.created_at) order by t.created_at desc)
 from (select * from menu.stamp_transactions where customer_id = c.id order by created_at desc limit 10) t), '[]'::jsonb),
 'last_stamp_at', (select max(created_at) from menu.stamp_transactions where customer_id = c.id),
 'orders', coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'number',o.number,'total',o.total,'created_at',o.created_at,'status',o.status) order by o.created_at desc)
 from (select * from menu.orders where customer_id = c.id order by created_at desc limit 10) o), '[]'::jsonb)
 );
end $function$;
