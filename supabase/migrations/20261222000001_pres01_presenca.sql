-- PRES-01: presença das aulas e oficinas marcada no site (no lugar da planilha). Idempotente e aditiva.
-- Cria 2 tabelas e 4 funções; não altera nenhuma tabela existente nem suas regras.
-- Liga-se ao calendário (calendario.id) e aos aprovados (processo_seletivo_aprovados.id) só por chave:
-- nenhum nome, e-mail ou telefone é copiado para as tabelas novas.
-- Depende de 20261210000002_perm02_areas_cargos.sql (cargos) e 20261210000001 (calendario.categoria).
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261222000001_pres01_presenca.sql
--
-- Quem VÊ: quem tem algum cargo e o admin do painel (is_admin). Sem cargo, não vê nada.
-- Quem MARCA: diretor e colaborador de Administrativo e de Acadêmico, presidente, admin (cargo) e is_admin.
-- Tecnologia, Marketing e Parcerias só veem.
begin;

do $$
begin
  if to_regprocedure('lida_interno.tem_algum_cargo(uuid)') is null
     or to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.da_area(uuid,text)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
  if to_regclass('public.calendario') is null
     or to_regclass('public.processo_seletivo_aprovados') is null
     or to_regclass('public.processos_seletivos') is null then
    raise exception 'Faltam calendario, processos_seletivos ou processo_seletivo_aprovados';
  end if;
end $$;

-- ============================================================
-- 1) Funções (respondem só sobre quem está chamando, auth.uid())
-- ============================================================

create or replace function lida_interno.pode_ver_presenca()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.tem_algum_cargo(auth.uid()) or coalesce(public.is_admin(auth.uid()), false))
$$;

create or replace function lida_interno.pode_marcar_presenca()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_gestor_geral(auth.uid())
          or lida_interno.da_area(auth.uid(), 'administrativo')
          or lida_interno.da_area(auth.uid(), 'academico')
          or coalesce(public.is_admin(auth.uid()), false))
$$;

-- turma de processo seletivo NÃO publicado (exibir_site): só admin, presidente e is_admin
create or replace function lida_interno.ve_turma_oculta()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_gestor_geral(auth.uid()) or coalesce(public.is_admin(auth.uid()), false))
$$;

revoke all on function lida_interno.pode_ver_presenca(), lida_interno.pode_marcar_presenca(),
  lida_interno.ve_turma_oculta() from public, anon;
grant execute on function lida_interno.pode_ver_presenca(), lida_interno.pode_marcar_presenca(),
  lida_interno.ve_turma_oculta() to authenticated;

-- ============================================================
-- 2) Tabelas
-- ============================================================

-- Uma linha = a pessoa esteve naquele encontro. Desmarcar apaga a linha.
create table if not exists public.presencas (
  aprovado_id uuid not null references public.processo_seletivo_aprovados (id) on delete cascade,
  calendario_id uuid not null references public.calendario (id) on delete cascade,
  marcado_por uuid references auth.users (id) on delete set null,
  marcado_em timestamptz not null default now(),
  primary key (aprovado_id, calendario_id)
);
create index if not exists presencas_calendario_idx on public.presencas (calendario_id);

-- Termo assinado por pessoa (sim/não). Sem linha = não assinou.
create table if not exists public.presenca_termos (
  aprovado_id uuid primary key references public.processo_seletivo_aprovados (id) on delete cascade,
  assinado boolean not null default false,
  link_termo text,
  marcado_por uuid references auth.users (id) on delete set null,
  marcado_em timestamptz not null default now()
);

-- link opcional do documento (Drive etc.): só http(s), sem espaços, até 500 caracteres
alter table public.presenca_termos add column if not exists link_termo text;
alter table public.presenca_termos drop constraint if exists presenca_termos_link_http;
alter table public.presenca_termos add constraint presenca_termos_link_http
  check (link_termo is null or (length(link_termo) <= 500 and link_termo ~* '^https?://[^[:space:]]+$'));

comment on table public.presencas is
  'Presença nas aulas e oficinas (calendario). Uma linha = presente. Só chaves; sem dados pessoais.';
comment on table public.presenca_termos is
  'Termo assinado (sim/não) e link opcional do documento, por aprovado. Sem dados pessoais.';

-- quem marcou e quando são sempre os verdadeiros, mesmo que o cliente mande outros
create or replace function public.presenca_carimbo()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.marcado_por := auth.uid();
  new.marcado_em := now();
  return new;
end $$;
revoke all on function public.presenca_carimbo() from public, anon;

drop trigger if exists presencas_carimbo on public.presencas;
create trigger presencas_carimbo before insert on public.presencas
  for each row execute function public.presenca_carimbo();
drop trigger if exists presenca_termos_carimbo on public.presenca_termos;
create trigger presenca_termos_carimbo before insert or update on public.presenca_termos
  for each row execute function public.presenca_carimbo();

-- Só vale presença em aula ou oficina ativa, da mesma época da turma (periodo "2026.2" = jul a dez de 2026),
-- e de turma publicada (exceto para admin, presidente e is_admin). Roda com os direitos do dono para ler as tabelas.
create or replace function public.presenca_valida()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_exibir boolean; v_periodo text; v_m text[];
  v_ativo boolean; v_data date; v_categoria text; v_tipo text; v_sem integer;
begin
  select p.exibir_site, p.periodo into v_exibir, v_periodo
    from public.processo_seletivo_aprovados a
    join public.processos_seletivos p on p.id = a.processo_id
   where a.id = new.aprovado_id;
  if not found then return new; end if;  -- a chave estrangeira recusa
  if v_exibir is not true and not lida_interno.ve_turma_oculta() then
    raise exception 'Turma não publicada' using errcode = '22023';
  end if;
  if tg_table_name = 'presencas' then
    select c.ativo, c.data::date, c.categoria, c.tipo into v_ativo, v_data, v_categoria, v_tipo
      from public.calendario c where c.id = new.calendario_id;
    if not found then return new; end if;
    if v_ativo is not true then
      raise exception 'Encontro inativo' using errcode = '22023';
    end if;
    if coalesce(v_categoria, case when v_tipo in ('Reunião', 'Estudo') then 'aula' else 'evento' end)
       not in ('aula', 'oficina') then
      raise exception 'Só aula ou oficina tem presença' using errcode = '22023';
    end if;
    v_m := regexp_match(v_periodo, '(\d{4})\D+([12])');
    if v_m is not null then
      v_sem := case when extract(month from v_data) <= 6 then 1 else 2 end;
      if extract(year from v_data)::text <> v_m[1] or v_sem::text <> v_m[2] then
        raise exception 'Encontro fora da época da turma' using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.presenca_valida() from public, anon;

drop trigger if exists presencas_valida on public.presencas;
create trigger presencas_valida before insert on public.presencas
  for each row execute function public.presenca_valida();
drop trigger if exists presenca_termos_valida on public.presenca_termos;
create trigger presenca_termos_valida before insert on public.presenca_termos
  for each row execute function public.presenca_valida();

-- ============================================================
-- 3) Regras de acesso (RLS)
-- ============================================================

alter table public.presencas enable row level security;
alter table public.presenca_termos enable row level security;

-- o Supabase libera tudo em tabela nova: fecha antes e abre só o necessário
revoke all on public.presencas, public.presenca_termos from anon, authenticated;
grant select, delete on public.presencas to authenticated;
grant insert (aprovado_id, calendario_id) on public.presencas to authenticated;
grant select on public.presenca_termos to authenticated;
grant insert (aprovado_id, assinado, link_termo), update (assinado, link_termo) on public.presenca_termos to authenticated;

drop policy if exists "Presença: ver" on public.presencas;
create policy "Presença: ver" on public.presencas for select to authenticated
  using (lida_interno.pode_ver_presenca());
drop policy if exists "Presença: marcar" on public.presencas;
create policy "Presença: marcar" on public.presencas for insert to authenticated
  with check (lida_interno.pode_marcar_presenca());
drop policy if exists "Presença: desmarcar" on public.presencas;
create policy "Presença: desmarcar" on public.presencas for delete to authenticated
  using (lida_interno.pode_marcar_presenca());

drop policy if exists "Termo: ver" on public.presenca_termos;
create policy "Termo: ver" on public.presenca_termos for select to authenticated
  using (lida_interno.pode_ver_presenca());
drop policy if exists "Termo: marcar" on public.presenca_termos;
create policy "Termo: marcar" on public.presenca_termos for insert to authenticated
  with check (lida_interno.pode_marcar_presenca());
drop policy if exists "Termo: alterar" on public.presenca_termos;
create policy "Termo: alterar" on public.presenca_termos for update to authenticated
  using (lida_interno.pode_marcar_presenca()) with check (lida_interno.pode_marcar_presenca());

-- ============================================================
-- 4) Leitura da turma: só nomes dos aprovados, sem mexer nas regras das tabelas deles
-- (quem é do Acadêmico não lê processo_seletivo_aprovados direto; estas funções entregam só o necessário)
-- ============================================================

create or replace function public.presenca_turmas()
returns table (id uuid, titulo text, periodo text, total integer)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.pode_ver_presenca() then
    raise exception 'Sem permissão para ver a presença' using errcode = '42501';
  end if;
  return query
    select p.id, p.titulo::text, p.periodo::text, count(a.id)::integer
    from public.processos_seletivos p
    join public.processo_seletivo_aprovados a on a.processo_id = p.id
    where p.exibir_site is true or lida_interno.ve_turma_oculta()
    group by p.id, p.titulo, p.periodo, p.created_at
    order by p.created_at desc nulls last, p.titulo;
end $$;

drop function if exists public.presenca_alunos(uuid);
create function public.presenca_alunos(p_processo uuid)
returns table (aprovado_id uuid, nome text, ordem integer, termo_assinado boolean, link_termo text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.pode_ver_presenca() then
    raise exception 'Sem permissão para ver a presença' using errcode = '42501';
  end if;
  return query
    select a.id, a.nome::text, a.ordem::integer, coalesce(t.assinado, false), t.link_termo
    from public.processo_seletivo_aprovados a
    left join public.presenca_termos t on t.aprovado_id = a.id
    where a.processo_id = p_processo
      and (lida_interno.ve_turma_oculta()
           or exists (select 1 from public.processos_seletivos p where p.id = a.processo_id and p.exibir_site is true))
    order by a.nome;
end $$;

revoke all on function public.presenca_turmas(), public.presenca_alunos(uuid) from public, anon;
grant execute on function public.presenca_turmas(), public.presenca_alunos(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
