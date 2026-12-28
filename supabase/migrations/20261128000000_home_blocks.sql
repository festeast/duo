-- Үй блоктары: ас мәзірі, бюджет, мақсат.
-- Бұл файл өздігінен жеткілікті: планнердің базасы әлі қосылмаған болса, соны да жасайды.
create table if not exists public.family_picks (
  user_id uuid not null references public.profiles on delete cascade,
  member_id uuid not null references public.profiles on delete cascade,
  primary key (user_id, member_id),
  check (user_id <> member_id)
);

create or replace function public.is_family(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_friend(a, b)
    and exists (select 1 from public.family_picks where user_id = a and member_id = b)
    and exists (select 1 from public.family_picks where user_id = b and member_id = a)
$$;

create table if not exists public.planner_items (
  owner uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('event', 'shop', 'bday', 'name', 'pray', 'log', 'daily', 'goals', 'cfg')),
  key text not null check (length(key) <= 80),
  data jsonb not null check (pg_column_size(data) <= 8000),
  updated_at timestamptz not null default now(),
  primary key (owner, kind, key)
);

alter table public.family_picks enable row level security;
alter table public.planner_items enable row level security;

drop policy if exists "picks involved" on public.family_picks;
create policy "picks involved" on public.family_picks for select to authenticated
  using (auth.uid() in (user_id, member_id));
drop policy if exists "picks add own" on public.family_picks;
create policy "picks add own" on public.family_picks for insert to authenticated
  with check (user_id = auth.uid() and public.is_friend(user_id, member_id));
drop policy if exists "picks remove own" on public.family_picks;
create policy "picks remove own" on public.family_picks for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "planner own or family" on public.planner_items;
create policy "planner own or family" on public.planner_items for all to authenticated
  using (owner = auth.uid() or public.is_family(auth.uid(), owner))
  with check (owner = auth.uid() or public.is_family(auth.uid(), owner));

do $$ begin
  alter publication supabase_realtime add table public.planner_items;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.family_picks;
exception when duplicate_object then null; end $$;

alter table public.planner_items drop constraint if exists planner_items_kind_check;
alter table public.planner_items add constraint planner_items_kind_check
  check (kind in ('event', 'shop', 'bday', 'name', 'pray', 'log', 'daily', 'goals', 'cfg', 'menu', 'budget', 'expense', 'goal'));
