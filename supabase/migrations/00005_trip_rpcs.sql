-- Create a trip seeded from a template's items
create or replace function public.create_trip_from_template(
  p_template_id uuid,
  p_name        text,
  p_date_from   date,
  p_date_to     date
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_trip_id uuid;
  v_uid     uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.trips (user_id, name, date_from, date_to)
    values (v_uid, p_name, p_date_from, p_date_to)
    returning id into v_trip_id;

  insert into public.trip_items (trip_id, item_id, quantity, sort_order)
    select v_trip_id, ti.item_id, ti.quantity, row_number() over (order by i.name) - 1
      from public.template_items ti
      join public.templates t on t.id = ti.template_id and t.user_id = v_uid
      join public.items i     on i.id = ti.item_id and i.archived_at is null
     where ti.template_id = p_template_id;

  return v_trip_id;
end
$$;

-- Create a trip seeded by duplicating another trip
create or replace function public.create_trip_from_trip(
  p_source_trip_id uuid,
  p_name           text,
  p_date_from      date,
  p_date_to        date
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_trip_id uuid;
  v_uid     uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.trips (user_id, name, date_from, date_to)
    values (v_uid, p_name, p_date_from, p_date_to)
    returning id into v_trip_id;

  insert into public.trip_items (trip_id, item_id, quantity, note, sort_order)
    select v_trip_id, ti.item_id, ti.quantity, ti.note, ti.sort_order
      from public.trip_items ti
      join public.trips src on src.id = ti.trip_id and src.user_id = v_uid
     where ti.trip_id = p_source_trip_id;

  return v_trip_id;
end
$$;

-- Save a trip's current item set as a new template
create or replace function public.save_trip_as_template(
  p_trip_id     uuid,
  p_name        text,
  p_description text
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_template_id uuid;
  v_uid         uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.templates (user_id, name, description)
    values (v_uid, p_name, p_description)
    returning id into v_template_id;

  insert into public.template_items (template_id, item_id, quantity)
    select v_template_id, ti.item_id, ti.quantity
      from public.trip_items ti
      join public.trips t on t.id = ti.trip_id and t.user_id = v_uid
     where ti.trip_id = p_trip_id;

  return v_template_id;
end
$$;

-- Reset all packed flags on a trip
create or replace function public.reset_trip(
  p_trip_id uuid
) returns void
language plpgsql
security invoker
as $$
begin
  update public.trip_items
    set packed = false
    where trip_id = p_trip_id
      and exists (
        select 1 from public.trips t
        where t.id = p_trip_id and t.user_id = auth.uid()
      );
end
$$;
