-- VitaFacile — schema Supabase per la sync cloud cifrata end-to-end
-- Eseguire una sola volta in Supabase Dashboard → SQL Editor → New query → Run.
--
-- Sicurezza:
--  * ogni riga appartiene a auth.users.id ed è protetta da Row Level Security (RLS);
--  * il client usa solo la chiave publishable/anon (mai service_role);
--  * il database contiene solo dati cifrati sul dispositivo (AES-256-GCM):
--    archivi, allegati e Garage non sono mai leggibili in chiaro da Supabase;
--  * envelope contiene solo la chiave dati del cloud avvolta (PBKDF2) e i dati
--    crittografici per la chiave di recupero, mai una chiave in chiaro.

-- 1. Envelope della chiave del cloud (una riga per utente)
create table if not exists public.vf_vaults (
  user_id uuid primary key references auth.users(id) on delete cascade,
  envelope jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. Elementi cifrati: archivio principale, Garage e allegati
create table if not exists public.vf_vault_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('archive', 'garage', 'attachment')),
  item_id text not null check (char_length(item_id) between 1 and 120),
  rev bigint not null default 1,
  iv text not null check (char_length(iv) between 12 and 64),
  ciphertext text not null check (char_length(ciphertext) > 0),
  size integer not null default 0 check (size >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

create index if not exists vf_vault_items_user_updated_idx
  on public.vf_vault_items (user_id, updated_at);

-- 3. Revisione e timestamp gestiti dal server a ogni scrittura:
--    consentono al client di rilevare modifiche concorrenti (conflict detection).
create or replace function public.vf_vault_items_bump()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.rev := old.rev + 1;
  else
    new.rev := 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists vf_vault_items_bump on public.vf_vault_items;
create trigger vf_vault_items_bump
  before insert or update on public.vf_vault_items
  for each row execute function public.vf_vault_items_bump();

create or replace function public.vf_vaults_touch()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists vf_vaults_touch on public.vf_vaults;
create trigger vf_vaults_touch
  before insert or update on public.vf_vaults
  for each row execute function public.vf_vaults_touch();

-- 4. Row Level Security: ogni utente vede e modifica solo le proprie righe
alter table public.vf_vaults enable row level security;
alter table public.vf_vault_items enable row level security;

revoke all on table public.vf_vaults from anon, authenticated;
revoke all on table public.vf_vault_items from anon, authenticated;
grant select, insert, update, delete on table public.vf_vaults to authenticated;
grant select, insert, update, delete on table public.vf_vault_items to authenticated;

drop policy if exists "vf_vaults_owner_all" on public.vf_vaults;
create policy "vf_vaults_owner_all"
  on public.vf_vaults
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "vf_vault_items_owner_all" on public.vf_vault_items;
create policy "vf_vault_items_owner_all"
  on public.vf_vault_items
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5. Verifica facoltativa: devono risultare 2 tabelle con RLS attiva
-- select tablename, rowsecurity from pg_tables
--  where schemaname = 'public' and tablename in ('vf_vaults', 'vf_vault_items');
--
-- Nota: in Supabase Dashboard → Authentication → Providers → Email puoi lasciare
-- attiva la conferma email (l'app chiede di confermare prima del primo accesso)
-- oppure disattivarla per attivare la sync subito dopo la registrazione.
