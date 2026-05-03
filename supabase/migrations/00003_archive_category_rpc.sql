create or replace function public.archive_category_with_reassign(
  src uuid,
  dest uuid
) returns void
language plpgsql
security invoker
as $$
begin
  if src = dest then
    raise exception 'cannot reassign to self';
  end if;

  update public.items
    set category_id = dest
    where category_id = src and archived_at is null;

  update public.categories
    set archived_at = now()
    where id = src;
end
$$;
