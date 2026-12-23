-- Blood Line V106: rode uma vez em Supabase > SQL Editor
create table if not exists public.premier(
  user_id uuid primary key references auth.users on delete cascade,
  name text, rating int not null default 5000, wins int not null default 0,
  matches int not null default 0, streak int not null default 0,
  updated timestamptz not null default now());
create table if not exists public.premier_tickets(
  ticket uuid primary key default gen_random_uuid(),
  user_id uuid not null, created timestamptz not null default now());
-- só o servidor (chave secreta) grava; os jogadores só leem o ranking
alter table public.premier enable row level security;
alter table public.premier_tickets enable row level security;
drop policy if exists premier_ler on public.premier;
create policy premier_ler on public.premier for select using (true);
create or replace function public.premier_ticket() returns uuid
language sql security definer set search_path = public as $$
  delete from premier_tickets where user_id = auth.uid();
  insert into premier_tickets(user_id) values (auth.uid()) returning ticket;
$$;
revoke all on function public.premier_ticket() from public, anon;
grant execute on function public.premier_ticket() to authenticated;
