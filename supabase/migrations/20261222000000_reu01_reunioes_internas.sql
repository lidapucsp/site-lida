-- REU-01: reuniões internas e atas do LIDA. Aditiva e idempotente: cria uma tabela e funções novas,
-- não altera nenhuma tabela nem regra existente.
-- Depende de 20261210000002_perm02_areas_cargos.sql (funções de cargo) e de public.is_admin(uuid).
-- Quem pode (aplicado aqui, por RLS; a tela só repete):
--   ver      qualquer pessoa com cargo (admin, presidente, diretor, colaborador) e o admin do painel (is_admin);
--            as reuniões "restritas à diretoria": só diretor (de qualquer área), presidente, admin e is_admin
--   criar e editar (inclui arquivar)  diretor de qualquer área, presidente, admin e is_admin
--   apagar de vez  só presidente, admin (cargo) e is_admin; os outros arquivam
--   sem cargo e visitante: nada
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261222000000_reu01_reunioes_internas.sql
begin;

do $$
begin
  if to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.tem_algum_cargo(uuid)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
end $$;

-- ============================================================
-- 1) Tabela
-- ============================================================
create table if not exists public.reunioes_internas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  participantes text not null default '' check (char_length(participantes) <= 2000),
  pauta text not null default '' check (char_length(pauta) <= 20000),
  ata text not null default '' check (char_length(ata) <= 100000),
  transcricao text not null default '' check (char_length(transcricao) <= 500000),
  encaminhamentos text not null default '' check (char_length(encaminhamentos) <= 20000),
  -- lista de {"titulo": "...", "url": "https://..."}
  anexos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(anexos) = 'array' and jsonb_array_length(anexos) <= 30 and pg_column_size(anexos) <= 20000
    -- cada anexo é um objeto com url de texto começando em http:// ou https:// (a tela também filtra)
    and not jsonb_path_exists(anexos, '$[*] ? (!(@.type() == "object" && @.url.type() == "string" && @.url like_regex "^https?://"))')),
  restrita boolean not null default false,
  arquivada_em timestamptz,
  criado_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reunioes_internas_data_idx on public.reunioes_internas (data desc);

-- ============================================================
-- 2) Funções (respondem só sobre quem chama, auth.uid())
-- ============================================================

-- tem cargo em qualquer área (diretor de qualquer área, não só uma)
create or replace function lida_interno.eh_diretor_de_alguma_area(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pessoas_cargos where pessoa_id = p_pessoa and cargo = 'diretor')
$$;

-- vê as reuniões abertas: qualquer cargo, ou admin do painel
create or replace function lida_interno.reunioes_ve()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.tem_algum_cargo(auth.uid()) or coalesce(public.is_admin(auth.uid()), false))
$$;

-- vê as restritas, cria e edita: diretor de qualquer área, presidente, admin ou admin do painel
create or replace function lida_interno.reunioes_edita()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_diretor_de_alguma_area(auth.uid())
          or lida_interno.eh_gestor_geral(auth.uid())
          or coalesce(public.is_admin(auth.uid()), false))
$$;

-- apaga de vez: presidente, admin ou admin do painel
create or replace function lida_interno.reunioes_apaga()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_gestor_geral(auth.uid()) or coalesce(public.is_admin(auth.uid()), false))
$$;

-- eh_diretor_de_alguma_area(uuid) é só de apoio (recebe qualquer uuid): ninguém a executa pela API.
-- As funções reunioes_* são security definer e a chamam com o poder do dono.
revoke all on function lida_interno.eh_diretor_de_alguma_area(uuid), lida_interno.reunioes_ve(),
  lida_interno.reunioes_edita(), lida_interno.reunioes_apaga() from public, anon, authenticated;
grant execute on function lida_interno.reunioes_ve(),
  lida_interno.reunioes_edita(), lida_interno.reunioes_apaga() to authenticated;

-- ============================================================
-- 3) Gatilho: quem criou e quando mudou não vêm do navegador
-- ============================================================
create or replace function lida_interno.reunioes_carimba()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
    new.created_at := now();
  else
    new.criado_por := old.criado_por;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists reunioes_internas_carimba on public.reunioes_internas;
create trigger reunioes_internas_carimba
  before insert or update on public.reunioes_internas
  for each row execute function lida_interno.reunioes_carimba();

-- ============================================================
-- 4) RLS
-- ============================================================
alter table public.reunioes_internas enable row level security;

revoke all on public.reunioes_internas from anon;
grant select, insert, update, delete on public.reunioes_internas to authenticated;

drop policy if exists "Reuniões: cargo vê abertas" on public.reunioes_internas;
create policy "Reuniões: cargo vê abertas" on public.reunioes_internas
  for select to authenticated
  using (restrita = false and lida_interno.reunioes_ve());

drop policy if exists "Reuniões: diretoria vê todas" on public.reunioes_internas;
create policy "Reuniões: diretoria vê todas" on public.reunioes_internas
  for select to authenticated
  using (lida_interno.reunioes_edita());

drop policy if exists "Reuniões: diretoria cria" on public.reunioes_internas;
create policy "Reuniões: diretoria cria" on public.reunioes_internas
  for insert to authenticated
  with check (lida_interno.reunioes_edita());

drop policy if exists "Reuniões: diretoria edita" on public.reunioes_internas;
create policy "Reuniões: diretoria edita" on public.reunioes_internas
  for update to authenticated
  using (lida_interno.reunioes_edita())
  with check (lida_interno.reunioes_edita());

drop policy if exists "Reuniões: presidência apaga" on public.reunioes_internas;
create policy "Reuniões: presidência apaga" on public.reunioes_internas
  for delete to authenticated
  using (lida_interno.reunioes_apaga());

commit;
