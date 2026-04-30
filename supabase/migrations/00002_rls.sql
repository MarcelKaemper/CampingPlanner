alter table public.categories enable row level security;
alter table public.items      enable row level security;

create policy "categories: owner can select" on public.categories
  for select using (user_id = auth.uid());
create policy "categories: owner can insert" on public.categories
  for insert with check (user_id = auth.uid());
create policy "categories: owner can update" on public.categories
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "categories: owner can delete" on public.categories
  for delete using (user_id = auth.uid());

create policy "items: owner can select" on public.items
  for select using (user_id = auth.uid());
create policy "items: owner can insert" on public.items
  for insert with check (user_id = auth.uid());
create policy "items: owner can update" on public.items
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "items: owner can delete" on public.items
  for delete using (user_id = auth.uid());
