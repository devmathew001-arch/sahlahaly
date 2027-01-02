-- The rebuild's console API. Same rules as api.sql: the page is static, every
-- call lands here, and a call is allowed only for an active owner/manager of
-- the business whose slug it passes. Tables stay closed to browsers.

-- ---------------------------------------------------------------- calendar
create or replace function public.book_console_calendar(p_slug text, p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_tz text; v_from date; v_to date;
begin
  v_biz := public.book_ctx(p_slug);
  v_tz := public.book_tz(v_biz);
  v_from := coalesce(p_from, (now() at time zone v_tz)::date);
  v_to := coalesce(p_to, v_from + 6);
  return jsonb_build_object(
    'ok', true, 'from', v_from, 'to', v_to, 'tz', v_tz,
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'color', coalesce(nullif(e.color, ''), '#6ef0d0'), 'job', e.job_title) order by e.created_at)
      from public.employees e where e.business_id = v_biz and e.is_active and e.is_bookable), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'reference', k.reference, 'start', k.starts_at, 'end', k.ends_at,
        'status', k.status::text, 'employee', k.employee_id,
        'service', coalesce(nullif(s.name_ar, ''), s.name),
        'client', c.name, 'phone', c.phone,
        'total', k.total_amount, 'paid', k.paid_amount, 'due', coalesce(k.due_now, 0),
        'source', k.source::text, 'note', k.internal_notes, 'customer_note', k.customer_notes,
        'proofs', (select count(*) from public.booking_payment_proofs p where p.booking_id = k.id))
      order by k.starts_at)
      from public.bookings k
      left join public.services s on s.id = k.service_id
      left join public.customers c on c.id = k.customer_id
      where k.business_id = v_biz
        and k.status not in ('cancelled', 'rejected')
        and (k.starts_at at time zone v_tz)::date between v_from and v_to), '[]'::jsonb));
end $$;
grant execute on function public.book_console_calendar(text, date, date) to authenticated;

-- ------------------------------------------------------------------- staff
create or replace function public.book_console_staff(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := public.book_ctx(p_slug);
  return jsonb_build_object('ok', true,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'phone', e.phone, 'email', e.email, 'job', e.job_title,
        'color', coalesce(nullif(e.color, ''), '#6ef0d0'), 'bookable', e.is_bookable, 'active', e.is_active,
        'services', coalesce((select jsonb_agg(es.service_id) from public.employee_services es where es.employee_id = e.id), '[]'::jsonb),
        'hours', coalesce((select jsonb_object_agg(h.weekday::text, jsonb_build_object('open', h.is_open, 'from', h.opens_at, 'to', h.closes_at))
                 from public.employee_working_hours h where h.employee_id = e.id), '{}'::jsonb),
        'upcoming', (select count(*) from public.bookings k where k.employee_id = e.id and k.starts_at > now() and k.status in ('pending','confirmed'))
      ) order by e.created_at)
      from public.employees e where e.business_id = v_biz), '[]'::jsonb));
end $$;
grant execute on function public.book_console_staff(text) to authenticated;

create or replace function public.book_console_staff_save(p_slug text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid; v_id uuid; v_week text; v_svc jsonb;
begin
  v_biz := public.book_ctx(p_slug);
  v_id := nullif(p->>'id', '')::uuid;
  if coalesce(btrim(p->>'name'), '') = '' then return jsonb_build_object('ok', false, 'error', 'name'); end if;

  if v_id is null then
    insert into public.employees (business_id, name, phone, email, job_title, color, is_bookable, is_active)
    values (v_biz, btrim(p->>'name'), nullif(p->>'phone',''), nullif(p->>'email',''),
            nullif(p->>'job',''), coalesce(nullif(p->>'color',''), '#6ef0d0'),
            coalesce((p->>'bookable')::boolean, true), coalesce((p->>'active')::boolean, true))
    returning id into v_id;
  else
    update public.employees set
      name = btrim(p->>'name'),
      phone = nullif(p->>'phone',''), email = nullif(p->>'email',''), job_title = nullif(p->>'job',''),
      color = coalesce(nullif(p->>'color',''), '#6ef0d0'),
      is_bookable = coalesce((p->>'bookable')::boolean, is_bookable),
      is_active = coalesce((p->>'active')::boolean, is_active)
    where id = v_id and business_id = v_biz;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;

  delete from public.employee_services where employee_id = v_id;
  if jsonb_typeof(p->'services') = 'array' then
    insert into public.employee_services (employee_id, service_id)
    select v_id, (x)::uuid from jsonb_array_elements_text(p->'services') x
    where exists (select 1 from public.services s where s.id = (x)::uuid and s.business_id = v_biz);
  end if;

  if jsonb_typeof(p->'hours') = 'object' then
    for v_week in select jsonb_object_keys(p->'hours') loop
      delete from public.employee_working_hours where employee_id = v_id and weekday = v_week::smallint;
      insert into public.employee_working_hours (employee_id, weekday, is_open, opens_at, closes_at)
      values (v_id, v_week::smallint,
              coalesce((p->'hours'->v_week->>'open')::boolean, false),
              nullif(p->'hours'->v_week->>'from','')::time,
              nullif(p->'hours'->v_week->>'to','')::time);
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
grant execute on function public.book_console_staff_save(text, jsonb) to authenticated;

create or replace function public.book_console_staff_del(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_biz uuid;
begin
  v_biz := public.book_ctx(p_slug);
  update public.employees set is_active = false, is_bookable = false where id = p_id and business_id = v_biz;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.book_console_staff_del(text, uuid) to authenticated;
