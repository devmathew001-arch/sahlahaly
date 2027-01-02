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
        'employee', (select e.name from public.employees e where e.id = k.employee_id), 'employee_id', k.employee_id,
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

