-- What the website needs to save games for players who sign in. Run it in the
-- SQL editor of the Supabase project. Running it again does no harm.

-- One row for each player, with the same content as a backup file.
create table if not exists public.saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  -- Goes up with each change, so that two devices notice each other.
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  -- Far more than years of games take.
  constraint saves_size check (octet_length(data::text) <= 1000000)
);

-- Players only reach their own row, and guests none.
alter table public.saves enable row level security;
revoke all on table public.saves from public, anon, authenticated;
grant select, insert (data), update (data) on table public.saves to authenticated;

drop policy if exists "Players read their own save" on public.saves;
create policy "Players read their own save" on public.saves
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Players add their own save" on public.saves;
create policy "Players add their own save" on public.saves
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Players change their own save" on public.saves;
create policy "Players change their own save" on public.saves
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.count_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.count_revision() from public, anon, authenticated;

drop trigger if exists count_revision on public.saves;
create trigger count_revision before update on public.saves
  for each row execute function public.count_revision();

-- Lets players delete their account, and the save along with it. It runs with
-- the rights of its owner, but only ever touches the player who calls it.
create or replace function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
