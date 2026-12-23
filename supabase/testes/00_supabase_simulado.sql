-- SÓ PARA TESTE LOCAL. Nunca rodar no Supabase.
-- Imita o mínimo do Supabase que as migrations do quadro usam: papéis, auth.uid(),
-- permissões padrão e as tabelas atuais envolvidas (só com as colunas necessárias).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, public to anon, authenticated, service_role;

-- o Supabase libera tudo em objetos novos de public
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
-- ...menos o que a SEG-02 já retirou
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon;
alter default privileges in schema public
  revoke truncate, references, trigger on tables from authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  is_admin boolean not null default false
);
alter table public.profiles enable row level security;
create policy "ler perfis" on public.profiles for select to authenticated using (true);

create function public.is_admin(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = p), false)
$$;

create table public.tarefas (id serial primary key);
create table public.tarefas_ecossistema (id serial primary key);
create table public.equipes (id serial primary key);
alter table public.tarefas enable row level security;
alter table public.tarefas_ecossistema enable row level security;
alter table public.equipes enable row level security;

-- AUTO-02: Storage simulado (buckets e objetos), só o necessário para as regras do bucket "certificados"
create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.buckets, storage.objects to authenticated, service_role;
