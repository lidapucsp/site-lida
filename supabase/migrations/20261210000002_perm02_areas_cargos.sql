-- PERM-02: áreas e cargos do sistema novo. Idempotente.
-- Só acrescenta: nenhuma tabela, coluna, regra ou dado atual é alterado.
-- profiles.is_admin continua valendo no site e no painel de hoje.
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261210000002_perm02_areas_cargos.sql
begin;

-- Pré-condições: se alguma falhar, nada é alterado.
do $$
begin
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'Tabela public.profiles não encontrada';
  end if;
end $$;

-- ============================================================
-- 1) Tabelas
-- ============================================================

create table if not exists public.areas (
  id text primary key,
  nome text not null unique,
  ordem integer not null default 0
);

comment on table public.areas is 'Áreas (diretorias) do LIDA no sistema novo';

insert into public.areas (id, nome, ordem) values
  ('marketing', 'Marketing', 1),
  ('academico', 'Acadêmico', 2),
  ('administrativo', 'Administrativo', 3),
  ('tecnologia', 'Tecnologia', 4),
  ('parcerias', 'Parcerias', 5)
on conflict (id) do nothing;

-- Uma linha por cargo. A mesma pessoa pode ter várias. Sem nenhuma linha = membro.
create table if not exists public.pessoas_cargos (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.profiles (id) on delete cascade,
  cargo text not null check (cargo in ('admin', 'presidente', 'diretor', 'colaborador')),
  area_id text references public.areas (id),
  created_at timestamptz not null default now(),
  -- diretor e colaborador são sempre de uma área; admin e presidente, de nenhuma
  constraint pessoas_cargos_area_check
    check ((cargo in ('diretor', 'colaborador')) = (area_id is not null))
);

comment on table public.pessoas_cargos is
  'Cargos de cada pessoa no sistema novo. Sem linha = membro';

create unique index if not exists pessoas_cargos_com_area
  on public.pessoas_cargos (pessoa_id, cargo, area_id) where area_id is not null;
create unique index if not exists pessoas_cargos_sem_area
  on public.pessoas_cargos (pessoa_id, cargo) where area_id is null;
create index if not exists pessoas_cargos_area on public.pessoas_cargos (area_id, cargo);

-- ============================================================
-- 2) Funções de apoio
-- Ficam num esquema que a API não expõe: servem às regras, não ao navegador.
-- ============================================================

create schema if not exists lida_interno;
revoke all on schema lida_interno from public, anon;
grant usage on schema lida_interno to authenticated;

create or replace function lida_interno.tem_cargo(p_pessoa uuid, p_cargo text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos
                 where pessoa_id = p_pessoa and cargo = p_cargo)
$$;

-- admin e presidente: veem tudo e criam para qualquer um
create or replace function lida_interno.eh_gestor_geral(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos
                 where pessoa_id = p_pessoa and cargo in ('admin', 'presidente'))
$$;

create or replace function lida_interno.dirige(p_pessoa uuid, p_area text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos
                 where pessoa_id = p_pessoa and cargo = 'diretor' and area_id = p_area)
$$;

-- diretor ou colaborador da área (será a base de "quem edita o conteúdo do site")
create or replace function lida_interno.da_area(p_pessoa uuid, p_area text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos
                 where pessoa_id = p_pessoa and area_id = p_area)
$$;

-- qualquer cargo = tem acesso ao sistema interno; membro não tem
create or replace function lida_interno.tem_algum_cargo(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos where pessoa_id = p_pessoa)
$$;

-- Quem dá e tira o cargo de admin: admin do sistema novo ou, na transição, admin do painel atual.
create or replace function lida_interno.pode_gerenciar_admin(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.is_admin(p_pessoa), false)
         or lida_interno.tem_cargo(p_pessoa, 'admin')
$$;

-- Quem dá e tira os outros cargos: os de cima e a presidência.
create or replace function lida_interno.pode_gerenciar_cargos(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select lida_interno.pode_gerenciar_admin(p_pessoa)
         or lida_interno.tem_cargo(p_pessoa, 'presidente')
$$;

revoke all on all functions in schema lida_interno from public, anon;
grant execute on function
  lida_interno.tem_algum_cargo(uuid),
  lida_interno.pode_gerenciar_cargos(uuid),
  lida_interno.pode_gerenciar_admin(uuid)
  to authenticated;

-- ============================================================
-- 3) Regras de acesso (RLS)
-- ============================================================

alter table public.areas enable row level security;
alter table public.pessoas_cargos enable row level security;

-- Permissões de base: o Supabase libera tudo em tabela nova, então fechamos antes.
revoke all on public.areas, public.pessoas_cargos from anon, authenticated;
grant select on public.areas to authenticated;
grant select, insert, update, delete on public.pessoas_cargos to authenticated;

drop policy if exists "Logados veem as áreas" on public.areas;
create policy "Logados veem as áreas" on public.areas
  for select to authenticated using (true);

-- Membro vê só os próprios cargos (nenhum); quem tem cargo vê o organograma.
drop policy if exists "Ver cargos" on public.pessoas_cargos;
create policy "Ver cargos" on public.pessoas_cargos
  for select to authenticated
  using (
    pessoa_id = auth.uid()
    or lida_interno.tem_algum_cargo(auth.uid())
    or lida_interno.pode_gerenciar_cargos(auth.uid())
  );

-- A presidência distribui cargos, menos o de admin: "using" vale para a linha
-- como está e "with check" para como ficaria.
-- regra de uma versão anterior deste arquivo: se ficar, a presidência consegue se dar admin
drop policy if exists "Admin gerencia cargos" on public.pessoas_cargos;
drop policy if exists "Admin e presidência gerenciam cargos" on public.pessoas_cargos;
create policy "Admin e presidência gerenciam cargos" on public.pessoas_cargos
  for all to authenticated
  using (lida_interno.pode_gerenciar_cargos(auth.uid())
         and (cargo <> 'admin' or lida_interno.pode_gerenciar_admin(auth.uid())))
  with check (lida_interno.pode_gerenciar_cargos(auth.uid())
              and (cargo <> 'admin' or lida_interno.pode_gerenciar_admin(auth.uid())));

commit;

notify pgrst, 'reload schema';
