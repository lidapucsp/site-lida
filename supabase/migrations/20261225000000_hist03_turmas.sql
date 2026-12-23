-- HIST-03 e HIST-04: acesso por semestre (turma) e acessos extras.
-- Desenho: Planejamentos/HIST-03-desenho.md (com as decisões do Eduardo de 23/12/2026).
-- Reversão: supabase/reversao/20261225000000_hist03_turmas.sql
-- Confirmação: supabase/auditoria/hist-03-confirmar.sql
--
-- ATENÇÃO: o interruptor acesso_config.filtro_ativo nasce DESLIGADO. Com ele desligado, NADA muda para ninguém:
-- aulas, materiais e perfis continuam visíveis a todo logado como hoje. Só se liga em janeiro, depois de ligar as contas às turmas.
-- Idempotente: pode rodar de novo.
begin;

-- ============================================================
-- 0) Pré-condições: se alguma falhar, nada é alterado.
-- ============================================================
do $$
declare t text;
begin
  if to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.tem_algum_cargo(uuid)') is null
     or to_regprocedure('lida_interno.da_area(uuid,text)') is null
     or to_regprocedure('lida_interno.eh_diretor_de_alguma_area(uuid)') is null then
    raise exception 'Aplique antes a PERM-02 e a REU-01 (funções de cargo não encontradas)';
  end if;
  if to_regprocedure('lida_interno.edita_conteudo(text)') is null then
    raise exception 'Aplique antes a PERM-05';
  end if;
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
  foreach t in array array['aulas', 'materiais', 'profiles', 'processos_seletivos', 'processo_seletivo_aprovados'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Tabela public.% não encontrada', t;
    end if;
  end loop;
  foreach t in array array['aulas', 'materiais'] loop
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t and column_name = 'id' and data_type = 'uuid') then
      raise exception 'public.%.id não é uuid: o desenho supõe uuid (ajuste a migration)', t;
    end if;
  end loop;
end $$;

-- ============================================================
-- 1) Tabelas
-- ============================================================

-- Turma = um semestre. A "turma atual" é a de início mais recente.
create table if not exists public.turmas (
  id          uuid primary key default gen_random_uuid(),
  codigo      text not null unique check (codigo ~ '^[0-9]{4}\.[12]$'),
  titulo      text not null check (char_length(titulo) between 1 and 120),
  inicio      date not null,
  fim         date not null,
  situacao    text not null default 'planejada' check (situacao in ('planejada', 'em_andamento', 'encerrada')),
  processo_id uuid references public.processos_seletivos (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint turmas_datas_ok check (fim >= inicio)
);

-- Pessoa <-> turma. Só chaves: nada de nome nem de e-mail copiado. Veterano = duas linhas.
create table if not exists public.turma_membros (
  id            uuid primary key default gen_random_uuid(),
  turma_id      uuid not null references public.turmas (id) on delete restrict,
  pessoa_id     uuid not null references public.profiles (id) on delete cascade,
  aprovado_id   uuid references public.processo_seletivo_aprovados (id) on delete set null,
  situacao      text not null default 'ativo' check (situacao in ('ativo', 'desligado')),
  observacao    text check (char_length(observacao) <= 300),
  vinculado_por uuid references public.profiles (id) on delete set null,
  vinculado_em  timestamptz not null default now(),
  unique (turma_id, pessoa_id)
);
create unique index if not exists turma_membros_aprovado_uq on public.turma_membros (aprovado_id) where aprovado_id is not null;
create index if not exists turma_membros_pessoa_idx on public.turma_membros (pessoa_id);

-- Turma no conteúdo. NULL = conteúdo geral (todas as turmas): é o que acontece hoje.
alter table public.aulas add column if not exists turma_id uuid references public.turmas (id) on delete restrict;
alter table public.materiais add column if not exists turma_id uuid references public.turmas (id) on delete restrict;
create index if not exists aulas_turma_idx on public.aulas (turma_id);
create index if not exists materiais_turma_idx on public.materiais (turma_id);

-- Acessos extras (HIST-04): uma linha libera a uma pessoa uma turma inteira OU uma aula OU um material.
create table if not exists public.acessos_extras (
  id            uuid primary key default gen_random_uuid(),
  pessoa_id     uuid not null references public.profiles (id) on delete cascade,
  turma_id      uuid references public.turmas (id) on delete cascade,
  aula_id       uuid references public.aulas (id) on delete cascade,
  material_id   uuid references public.materiais (id) on delete cascade,
  motivo        text not null check (char_length(btrim(motivo)) between 3 and 300),
  concedido_por uuid references public.profiles (id) on delete set null,
  concedido_em  timestamptz not null default now(),
  expira_em     timestamptz,
  revogado_em   timestamptz,
  revogado_por  uuid references public.profiles (id) on delete set null,
  constraint acessos_extras_um_alvo check (num_nonnulls(turma_id, aula_id, material_id) = 1)
);
create index if not exists acessos_extras_pessoa_idx on public.acessos_extras (pessoa_id) where revogado_em is null;
-- o mesmo acesso não pode estar ativo duas vezes (revogado libera um novo)
create unique index if not exists acessos_extras_ativo_uq on public.acessos_extras (pessoa_id, (coalesce(turma_id, aula_id, material_id))) where revogado_em is null;

-- Interruptor (uma linha só). Desligado = comportamento de hoje.
create table if not exists public.acesso_config (
  id             boolean primary key default true check (id),
  filtro_ativo   boolean not null default false,
  atualizado_por uuid references public.profiles (id) on delete set null,
  atualizado_em  timestamptz not null default now()
);
insert into public.acesso_config (id) values (true) on conflict (id) do nothing;

-- ============================================================
-- 2) Funções de apoio (esquema fora da API; respondem sobre auth.uid())
-- ============================================================

-- liga conta a turma, cria/encerra turma, classifica: admin, presidente, qualquer diretor, Administrativo e Acadêmico
create or replace function lida_interno.gerencia_turmas()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    coalesce(public.is_admin(auth.uid()), false)
    or lida_interno.eh_gestor_geral(auth.uid())
    or lida_interno.eh_diretor_de_alguma_area(auth.uid())
    or lida_interno.da_area(auth.uid(), 'administrativo')
    or lida_interno.da_area(auth.uid(), 'academico'))
$$;

-- concede e revoga acesso extra: admin, presidente e TODOS os diretores (colaborador não)
create or replace function lida_interno.concede_acesso()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    coalesce(public.is_admin(auth.uid()), false)
    or lida_interno.eh_gestor_geral(auth.uid())
    or lida_interno.eh_diretor_de_alguma_area(auth.uid()))
$$;

-- liga e desliga o filtro: admin e presidente
create or replace function lida_interno.altera_filtro()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    coalesce(public.is_admin(auth.uid()), false) or lida_interno.eh_gestor_geral(auth.uid()))
$$;

create or replace function lida_interno.filtro_ligado()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select filtro_ativo from public.acesso_config limit 1), false)
$$;

-- a pessoa logada vê este conteúdo (aula ou material)?
create or replace function lida_interno.ve_conteudo(p_turma uuid, p_tipo text, p_item uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
       not lida_interno.filtro_ligado()                        -- interruptor desligado = como hoje
    or p_turma is null                                         -- conteúdo geral
    or coalesce(public.is_admin(auth.uid()), false)
    or lida_interno.tem_algum_cargo(auth.uid())                -- diretoria e colaboradores veem todas as turmas
    or exists (select 1 from public.turma_membros m
               where m.pessoa_id = auth.uid() and m.turma_id = p_turma and m.situacao = 'ativo')
    or exists (select 1 from public.acessos_extras e
               where e.pessoa_id = auth.uid() and e.revogado_em is null
                 and (e.expira_em is null or e.expira_em > now())
                 and (e.turma_id = p_turma
                      or (p_tipo = 'aula' and e.aula_id = p_item)
                      or (p_tipo = 'material' and e.material_id = p_item))))
$$;

-- a pessoa logada vê o perfil de p_pessoa? (aba Membros)
-- Próprio perfil; admin e quem tem cargo veem todos; quem não tem cargo vê a diretoria (cargo), quem é da(s) mesma(s) turma(s)
-- e quem está na mesma equipe do Ecossistema.
create or replace function lida_interno.ve_perfil(p_pessoa uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
       not lida_interno.filtro_ligado()
    or p_pessoa = auth.uid()
    or coalesce(public.is_admin(auth.uid()), false)
    or lida_interno.tem_algum_cargo(auth.uid())
    or lida_interno.tem_algum_cargo(p_pessoa)
    or exists (select 1 from public.turma_membros a
               join public.turma_membros b on b.turma_id = a.turma_id
               where a.pessoa_id = auth.uid() and a.situacao = 'ativo'
                 and b.pessoa_id = p_pessoa and b.situacao = 'ativo')
    -- Ecossistema: quem está na mesma equipe vê os nomes (equipes e chat), seja de que turma for
    or exists (select 1 from public.membros_equipe a
               join public.membros_equipe b on b.equipe_id = a.equipe_id
               where a.user_id = auth.uid() and b.user_id = p_pessoa
                 and a.ativo is not false and b.ativo is not false))
$$;

-- palavras de um nome, sem acento, sem "de/da/do" (para sugerir o vínculo)
create or replace function lida_interno.nome_palavras(p text)
returns text[] language sql immutable set search_path = pg_catalog as $$
  select coalesce(array_agg(distinct w), '{}'::text[])
  from regexp_split_to_table(
         translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z]+') w
  where length(w) > 2 and w not in ('dos', 'das', 'del')
$$;

-- 0 a 1: palavras em comum / palavras de um ou de outro
create or replace function lida_interno.nome_semelhanca(a text, b text)
returns numeric language sql immutable set search_path = pg_catalog, lida_interno as $$
  with p as (select lida_interno.nome_palavras(a) as x, lida_interno.nome_palavras(b) as y),
       c as (select p.x, p.y, (select count(*) from unnest(p.x) w where w = any (p.y)) as comum from p)
  select case when cardinality(x) + cardinality(y) - comum = 0 then 0
              else round(comum::numeric / (cardinality(x) + cardinality(y) - comum), 2) end
  from c
$$;

revoke all on function lida_interno.gerencia_turmas(), lida_interno.concede_acesso(), lida_interno.altera_filtro(),
  lida_interno.filtro_ligado(), lida_interno.ve_conteudo(uuid, text, uuid), lida_interno.ve_perfil(uuid),
  lida_interno.nome_palavras(text), lida_interno.nome_semelhanca(text, text) from public, anon;
grant execute on function lida_interno.gerencia_turmas(), lida_interno.concede_acesso(), lida_interno.altera_filtro(),
  lida_interno.filtro_ligado(), lida_interno.ve_conteudo(uuid, text, uuid), lida_interno.ve_perfil(uuid),
  lida_interno.nome_palavras(text), lida_interno.nome_semelhanca(text, text) to authenticated;

-- ============================================================
-- 3) Gatilhos: carimbo feito pelo banco (o navegador não escolhe quem fez) e coerência
-- ============================================================

create or replace function public.hist_carimbo()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'turma_membros' then
    if tg_op = 'INSERT' then
      -- pelo navegador vale quem está logado; só a função manage-users (service role, sem auth.uid) informa quem ligou
      new.vinculado_por := coalesce(auth.uid(), new.vinculado_por); new.vinculado_em := now();
    else
      -- só situação, observação e o aprovado podem mudar; quem e quando do vínculo ficam
      new.pessoa_id := old.pessoa_id; new.turma_id := old.turma_id;
      new.vinculado_por := old.vinculado_por; new.vinculado_em := old.vinculado_em;
    end if;
    if new.aprovado_id is not null and not exists (
        select 1 from public.processo_seletivo_aprovados a
        join public.turmas t on t.processo_id = a.processo_id
        where a.id = new.aprovado_id and t.id = new.turma_id) then
      raise exception 'O aprovado não pertence ao processo seletivo desta turma' using errcode = '22023';
    end if;
  elsif tg_table_name = 'acessos_extras' then
    if tg_op = 'INSERT' then
      new.concedido_por := auth.uid(); new.concedido_em := now();
      new.revogado_em := null; new.revogado_por := null;
    else
      -- só dá para mudar a validade e revogar (uma vez); o resto fica como foi concedido
      new.pessoa_id := old.pessoa_id; new.turma_id := old.turma_id; new.aula_id := old.aula_id;
      new.material_id := old.material_id; new.motivo := old.motivo;
      new.concedido_por := old.concedido_por; new.concedido_em := old.concedido_em;
      if old.revogado_em is not null then
        new.revogado_em := old.revogado_em; new.revogado_por := old.revogado_por; new.expira_em := old.expira_em;
      elsif new.revogado_em is not null then
        new.revogado_em := now(); new.revogado_por := auth.uid();
      else
        new.revogado_por := null;
      end if;
    end if;
  elsif tg_table_name = 'turmas' then
    new.updated_at := now();
  elsif tg_table_name = 'acesso_config' then
    new.id := true; new.atualizado_por := auth.uid(); new.atualizado_em := now();
  end if;
  return new;
end $$;

drop trigger if exists turma_membros_carimbo on public.turma_membros;
create trigger turma_membros_carimbo before insert or update on public.turma_membros
  for each row execute function public.hist_carimbo();
drop trigger if exists acessos_extras_carimbo on public.acessos_extras;
create trigger acessos_extras_carimbo before insert or update on public.acessos_extras
  for each row execute function public.hist_carimbo();
drop trigger if exists turmas_carimbo on public.turmas;
create trigger turmas_carimbo before update on public.turmas
  for each row execute function public.hist_carimbo();
drop trigger if exists acesso_config_carimbo on public.acesso_config;
create trigger acesso_config_carimbo before update on public.acesso_config
  for each row execute function public.hist_carimbo();

-- ============================================================
-- 4) Regras (RLS) das tabelas novas
-- ============================================================
alter table public.turmas enable row level security;
alter table public.turma_membros enable row level security;
alter table public.acessos_extras enable row level security;
alter table public.acesso_config enable row level security;

drop policy if exists "Turmas: logado lê" on public.turmas;
create policy "Turmas: logado lê" on public.turmas for select to authenticated using (true);
drop policy if exists "Turmas: gestão cria" on public.turmas;
create policy "Turmas: gestão cria" on public.turmas for insert to authenticated with check (lida_interno.gerencia_turmas());
drop policy if exists "Turmas: gestão altera" on public.turmas;
create policy "Turmas: gestão altera" on public.turmas for update to authenticated
  using (lida_interno.gerencia_turmas()) with check (lida_interno.gerencia_turmas());
drop policy if exists "Turmas: presidência apaga" on public.turmas;
create policy "Turmas: presidência apaga" on public.turmas for delete to authenticated using (lida_interno.altera_filtro());

drop policy if exists "Vínculo: próprio ou gestão lê" on public.turma_membros;
create policy "Vínculo: próprio ou gestão lê" on public.turma_membros for select to authenticated
  using (pessoa_id = auth.uid() or lida_interno.gerencia_turmas() or lida_interno.concede_acesso());
drop policy if exists "Vínculo: gestão cria" on public.turma_membros;
create policy "Vínculo: gestão cria" on public.turma_membros for insert to authenticated
  with check (lida_interno.gerencia_turmas());
drop policy if exists "Vínculo: gestão altera" on public.turma_membros;
create policy "Vínculo: gestão altera" on public.turma_membros for update to authenticated
  using (lida_interno.gerencia_turmas()) with check (lida_interno.gerencia_turmas());
drop policy if exists "Vínculo: gestão remove" on public.turma_membros;
create policy "Vínculo: gestão remove" on public.turma_membros for delete to authenticated
  using (lida_interno.gerencia_turmas());

drop policy if exists "Extras: próprio ou quem concede lê" on public.acessos_extras;
create policy "Extras: próprio ou quem concede lê" on public.acessos_extras for select to authenticated
  using (pessoa_id = auth.uid() or lida_interno.concede_acesso());
drop policy if exists "Extras: quem concede cria" on public.acessos_extras;
create policy "Extras: quem concede cria" on public.acessos_extras for insert to authenticated
  with check (lida_interno.concede_acesso());
drop policy if exists "Extras: quem concede revoga" on public.acessos_extras;
create policy "Extras: quem concede revoga" on public.acessos_extras for update to authenticated
  using (lida_interno.concede_acesso()) with check (lida_interno.concede_acesso());
-- sem delete: revogar é marcar revogado_em (o registro fica)

drop policy if exists "Config: logado lê" on public.acesso_config;
create policy "Config: logado lê" on public.acesso_config for select to authenticated using (true);
drop policy if exists "Config: presidência altera" on public.acesso_config;
create policy "Config: presidência altera" on public.acesso_config for update to authenticated
  using (lida_interno.altera_filtro()) with check (lida_interno.altera_filtro());

revoke all on public.turmas, public.turma_membros, public.acessos_extras, public.acesso_config from anon, authenticated;
grant select, insert, update, delete on public.turmas to authenticated;
grant select, insert, update, delete on public.turma_membros to authenticated;
grant select, insert, update on public.acessos_extras to authenticated;
grant select, update on public.acesso_config to authenticated;

-- ============================================================
-- 5) Troca das regras de leitura do membro (aulas, materiais, perfis)
-- As regras "Área …" (PERM-05) e de admin ficam como estão. As regras abertas antigas saem
-- (leitura soma por OU: com elas de pé, o filtro não valeria). Com o interruptor desligado,
-- as regras novas liberam tudo, então nada muda até ligar.
-- ============================================================
-- Regra de leitura "aberta" = a condição não restringe ninguém: só true, ativo = true, ativo IS TRUE, id IS NOT NULL,
-- auth.uid() IS NOT NULL (e combinações com AND). Usada aqui e na confirmação.
create or replace function lida_interno.politica_aberta(p_qual text)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select p_qual is not null and
    regexp_replace(
      replace(replace(replace(replace(replace(replace(replace(replace(
        regexp_replace(lower(p_qual), '[() ]', '', 'g'),
        'auth.uid=authenticated', ''), 'auth.role=''authenticated''', ''), 'auth.uidisnotnull', ''), 'idisnotnull', ''),
        'ativoistrue', ''), 'ativo=true', ''), 'true', ''), 'and', ''),
      '::[a-z]+', '', 'g') = ''
$$;
revoke all on function lida_interno.politica_aberta(text) from public, anon;
grant execute on function lida_interno.politica_aberta(text) to authenticated;

do $$
declare t text; r record; apagadas integer; ja_trocada boolean;
begin
  foreach t in array array['aulas', 'materiais', 'profiles'] loop
    apagadas := 0;
    for r in select policyname from pg_policies
             where schemaname = 'public' and tablename = t and cmd = 'SELECT'
               and lida_interno.politica_aberta(qual)
               and (roles && array['authenticated', 'public']::name[])
    loop
      execute format('drop policy %I on public.%I', r.policyname, t);
      apagadas := apagadas + 1;
    end loop;
    ja_trocada := exists (select 1 from pg_policies where schemaname = 'public' and tablename = t
      and policyname in ('Membro vê aulas da turma', 'Membro vê materiais da turma', 'Perfis: própria turma ou cargo'));
    -- se não achou nenhuma regra aberta e a troca ainda não foi feita, o filtro ficaria sem efeito: aborta tudo
    if apagadas = 0 and not ja_trocada then
      raise exception 'Nenhuma regra de leitura aberta encontrada em public.%: a migration foi abortada (nada mudou). Liste as regras com auditoria/seg-02-consultas.sql e ajuste.', t;
    end if;
    raise notice 'public.%: % regra(s) de leitura aberta retirada(s)', t, apagadas;
  end loop;
end $$;

drop policy if exists "Membro vê aulas da turma" on public.aulas;
create policy "Membro vê aulas da turma" on public.aulas for select to authenticated
  using (ativo = true and lida_interno.ve_conteudo(turma_id, 'aula', id));

drop policy if exists "Membro vê materiais da turma" on public.materiais;
create policy "Membro vê materiais da turma" on public.materiais for select to authenticated
  using (ativo = true and lida_interno.ve_conteudo(turma_id, 'material', id));

drop policy if exists "Perfis: própria turma ou cargo" on public.profiles;
create policy "Perfis: própria turma ou cargo" on public.profiles for select to authenticated
  using (lida_interno.ve_perfil(id));

-- ============================================================
-- 6) Funções para as telas
-- ============================================================

-- Sugere pares conta x aprovado pelo nome (só gestão). Não devolve e-mail: o aprovado não tem e-mail.
create or replace function public.sugerir_vinculos(p_turma uuid)
returns table (pessoa_id uuid, pessoa_nome text, pessoa_usuario text, aprovado_id uuid, aprovado_nome text, semelhanca numeric)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.gerencia_turmas() then
    raise exception 'Sem permissão para ligar contas às turmas' using errcode = '42501';
  end if;
  return query
  select p.id, coalesce(p.full_name, p.username)::text, p.username::text, a.id, a.nome::text,
         lida_interno.nome_semelhanca(p.full_name, a.nome)
  from public.turmas t
  join public.processo_seletivo_aprovados a on a.processo_id = t.processo_id
  cross join public.profiles p
  where t.id = p_turma
    and not exists (select 1 from public.turma_membros m where m.aprovado_id = a.id)
    and not exists (select 1 from public.turma_membros m where m.pessoa_id = p.id and m.turma_id = p_turma)
    and lida_interno.nome_semelhanca(p.full_name, a.nome) >= 0.4
  order by 6 desc, 2, 5;
end $$;

-- Coloca uma turma em todo conteúdo ainda sem turma, dentro de um período de datas (só quem edita o Acadêmico:
-- vale o RLS de quem chama, esta função não é definer).
create or replace function public.classificar_conteudo(p_tipo text, p_turma uuid, p_de date, p_ate date)
returns integer language plpgsql set search_path = public, pg_temp as $$
declare n integer;
begin
  if p_tipo not in ('aula', 'material') then
    raise exception 'Tipo inválido: use aula ou material' using errcode = '22023';
  end if;
  if p_de is null or p_ate is null or p_ate < p_de then
    raise exception 'Informe o período (de, até)' using errcode = '22023';
  end if;
  if not exists (select 1 from public.turmas where id = p_turma) then
    raise exception 'Turma não encontrada' using errcode = '22023';
  end if;
  if p_tipo = 'aula' then
    update public.aulas set turma_id = p_turma
    where turma_id is null and data_aula::date between p_de and p_ate;
  else
    update public.materiais set turma_id = p_turma
    where turma_id is null and data_material::date between p_de and p_ate;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.hist_carimbo(), public.sugerir_vinculos(uuid), public.classificar_conteudo(text, uuid, date, date) from public, anon;
grant execute on function public.sugerir_vinculos(uuid), public.classificar_conteudo(text, uuid, date, date) to authenticated;

-- ============================================================
-- 7) Turmas iniciais (editáveis na tela). 2026.1 nasce vazia: ninguém é recadastrado.
-- ============================================================
insert into public.turmas (codigo, titulo, inicio, fim, situacao, processo_id)
select '2026.1', 'Turma 2026.1', date '2026-01-01', date '2026-06-30', 'encerrada',
       (select id from public.processos_seletivos where periodo = '2026.1' order by created_at desc nulls last limit 1)
where not exists (select 1 from public.turmas where codigo = '2026.1');

insert into public.turmas (codigo, titulo, inicio, fim, situacao, processo_id)
select '2026.2', 'Turma 2026.2', date '2026-07-01', date '2026-12-31', 'em_andamento',
       (select id from public.processos_seletivos where periodo = '2026.2' order by created_at desc nulls last limit 1)
where not exists (select 1 from public.turmas where codigo = '2026.2');

commit;

notify pgrst, 'reload schema';
