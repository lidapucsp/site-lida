-- DOC-01a: checklist de termos de adesão assinados, por turma. O termo continua no Drive privado;
-- o site guarda só o ESTADO (pendente, entregue, dispensado), o link e quem mudou. Idempotente e aditiva.
-- Reaproveita public.presenca_termos (PRES-01): acrescenta colunas e 2 funções; nenhuma tabela nova.
-- Depende de PRES-01 (20261222000001), HIST-03 (20261225000000, turmas) e PERM-02 (cargos).
-- Reversão: supabase/reversao/20261228000000_doc01_termos.sql
-- Confirmação: supabase/auditoria/doc-01-confirmar.sql
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md (seção DOC-01a)
--
-- Quem VÊ e quem EDITA o termo: diretor e colaborador do Administrativo, presidente, admin (cargo) e is_admin.
-- ATENÇÃO (muda a PRES-01): Acadêmico, Marketing, Tecnologia e Parcerias deixam de ver o termo (estado e link),
-- que tem dado pessoal e assinatura. A presença em si não muda para ninguém.
begin;

do $$
begin
  if to_regclass('public.presenca_termos') is null or to_regprocedure('public.presenca_alunos(uuid)') is null then
    raise exception 'Aplique antes 20261222000001_pres01_presenca.sql';
  end if;
  if to_regclass('public.turmas') is null then
    raise exception 'Aplique antes 20261225000000_hist03_turmas.sql';
  end if;
  if to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.da_area(uuid,text)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
end $$;

-- ============================================================
-- 1) Quem gerencia os termos
-- ============================================================
create or replace function lida_interno.pode_gerir_termos()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_gestor_geral(auth.uid())
          or lida_interno.da_area(auth.uid(), 'administrativo')
          or coalesce(public.is_admin(auth.uid()), false))
$$;
revoke all on function lida_interno.pode_gerir_termos() from public, anon;
grant execute on function lida_interno.pode_gerir_termos() to authenticated;

-- ============================================================
-- 2) Colunas novas (o navegador NÃO ganha permissão de escrever nelas: só pela função termo_registrar)
-- ============================================================
alter table public.presenca_termos add column if not exists estado text not null default 'pendente';
alter table public.presenca_termos add column if not exists entregue_em date;
alter table public.presenca_termos add column if not exists dispensa_motivo text;

-- quem já estava com "assinado" passa a "entregue", sem mexer em quem marcou nem quando
alter table public.presenca_termos disable trigger presenca_termos_carimbo;
update public.presenca_termos
   set estado = 'entregue', entregue_em = (marcado_em at time zone 'America/Sao_Paulo')::date
 where assinado and estado = 'pendente';
alter table public.presenca_termos enable trigger presenca_termos_carimbo;

alter table public.presenca_termos drop constraint if exists presenca_termos_estado_ok;
alter table public.presenca_termos add constraint presenca_termos_estado_ok
  check (estado in ('pendente', 'entregue', 'dispensado'));
alter table public.presenca_termos drop constraint if exists presenca_termos_motivo_ok;
alter table public.presenca_termos add constraint presenca_termos_motivo_ok
  check ((estado = 'dispensado' and char_length(btrim(dispensa_motivo)) between 3 and 300)
         or (estado <> 'dispensado' and dispensa_motivo is null));

comment on column public.presenca_termos.estado is 'pendente, entregue (termo no Drive) ou dispensado (com motivo). assinado = (estado = entregue).';
comment on column public.presenca_termos.dispensa_motivo is 'Só quando dispensado: por que não precisa entregar o termo.';

-- link do termo: só https (o termo tem dado pessoal). NOT VALID vale já para gravações novas; linhas antigas com http://
-- (se houver) não são alteradas nem apagadas: a conferência delas fica por conta do aviso abaixo.
alter table public.presenca_termos drop constraint if exists presenca_termos_link_http;
alter table public.presenca_termos add constraint presenca_termos_link_http
  check (link_termo is null or (length(link_termo) <= 500 and link_termo ~* '^https://[^[:space:]]+$')) not valid;
do $$
begin
  if exists (select 1 from public.presenca_termos where link_termo is not null and link_termo !~* '^https://') then
    raise notice 'DOC-01a: há link_termo com http:// (veja: select aprovado_id, link_termo from public.presenca_termos where link_termo !~* ''^https://''). Troque por https e rode: alter table public.presenca_termos validate constraint presenca_termos_link_http;';
  else
    alter table public.presenca_termos validate constraint presenca_termos_link_http;
  end if;
end $$;

-- mantém assinado (usado pela Presença) e estado sempre de acordo, e a data de entrega
create or replace function public.presenca_termos_sincroniza()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.estado = 'pendente' and new.assinado then new.estado := 'entregue'; end if;
  elsif new.estado is distinct from old.estado then
    null;  -- o estado manda
  elsif old.estado = 'dispensado' and (new.assinado or new.link_termo is distinct from old.link_termo) then
    -- o caminho da Presença (caixa e link) não desfaz a dispensa: só termo_registrar, com o estado
    raise exception 'Termo dispensado: mude em Termos de adesão' using errcode = '22023';
  elsif new.assinado is distinct from old.assinado then
    new.estado := case when new.assinado then 'entregue' else 'pendente' end;
    if not new.assinado then new.link_termo := null; end if;  -- como termo_registrar: pendente não guarda link
  end if;
  new.assinado := (new.estado = 'entregue');
  if new.estado = 'entregue' then
    new.entregue_em := coalesce(case when tg_op = 'UPDATE' and old.estado = 'entregue' then old.entregue_em end,
                                (now() at time zone 'America/Sao_Paulo')::date);
  else
    new.entregue_em := null;
  end if;
  if new.estado <> 'dispensado' then new.dispensa_motivo := null; end if;
  return new;
end $$;
revoke all on function public.presenca_termos_sincroniza() from public, anon;

drop trigger if exists presenca_termos_sincroniza on public.presenca_termos;
create trigger presenca_termos_sincroniza before insert or update on public.presenca_termos
  for each row execute function public.presenca_termos_sincroniza();

-- ============================================================
-- 3) Regras de acesso: o termo é só de quem gerencia (antes, qualquer cargo via PRES-01)
-- ============================================================
drop policy if exists "Termo: ver" on public.presenca_termos;
create policy "Termo: ver" on public.presenca_termos for select to authenticated
  using (lida_interno.pode_gerir_termos());
drop policy if exists "Termo: marcar" on public.presenca_termos;
create policy "Termo: marcar" on public.presenca_termos for insert to authenticated
  with check (lida_interno.pode_gerir_termos());
drop policy if exists "Termo: alterar" on public.presenca_termos;
create policy "Termo: alterar" on public.presenca_termos for update to authenticated
  using (lida_interno.pode_gerir_termos()) with check (lida_interno.pode_gerir_termos());

-- a lista da Presença deixa de entregar o termo a quem não gerencia
drop function if exists public.presenca_alunos(uuid);
create function public.presenca_alunos(p_processo uuid)
returns table (aprovado_id uuid, nome text, ordem integer, termo_assinado boolean, link_termo text, termo_dispensado boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.pode_ver_presenca() then
    raise exception 'Sem permissão para ver a presença' using errcode = '42501';
  end if;
  return query
    select a.id, a.nome::text, a.ordem::integer,
           coalesce(t.assinado, false) and lida_interno.pode_gerir_termos(),
           case when lida_interno.pode_gerir_termos() then t.link_termo end,
           coalesce(t.estado = 'dispensado', false) and lida_interno.pode_gerir_termos()
    from public.processo_seletivo_aprovados a
    left join public.presenca_termos t on t.aprovado_id = a.id
    where a.processo_id = p_processo
      and (lida_interno.ve_turma_oculta()
           or exists (select 1 from public.processos_seletivos p where p.id = a.processo_id and p.exibir_site is true))
    order by a.nome;
end $$;
revoke all on function public.presenca_alunos(uuid) from public, anon;
grant execute on function public.presenca_alunos(uuid) to authenticated;

-- ============================================================
-- 4) Lista e gravação do checklist
-- ============================================================
drop function if exists public.termos_lista();
create function public.termos_lista()
returns table (aprovado_id uuid, processo_id uuid, turma_codigo text, turma_titulo text, periodo text, nome text,
               estado text, link_termo text, entregue_em date, dispensa_motivo text,
               atualizado_por text, atualizado_em timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.pode_gerir_termos() then
    raise exception 'Sem permissão para ver os termos' using errcode = '42501';
  end if;
  return query
    select a.id, p.id, tu.codigo::text, coalesce(tu.titulo, p.titulo)::text, p.periodo::text, a.nome::text,
           coalesce(t.estado, 'pendente'), t.link_termo, t.entregue_em, t.dispensa_motivo,
           pr.full_name::text, t.marcado_em
    from public.processo_seletivo_aprovados a
    join public.processos_seletivos p on p.id = a.processo_id
    left join lateral (select x.codigo, x.titulo from public.turmas x where x.processo_id = p.id
                       order by x.inicio desc limit 1) tu on true
    left join public.presenca_termos t on t.aprovado_id = a.id
    left join public.profiles pr on pr.id = t.marcado_por
    where p.exibir_site is true or lida_interno.ve_turma_oculta()
    order by p.created_at desc nulls last, a.nome;
end $$;

drop function if exists public.termo_registrar(uuid, text, text, text);
create function public.termo_registrar(p_aprovado uuid, p_estado text, p_link text default null, p_motivo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_link text := nullif(btrim(p_link), '');
  v_motivo text := nullif(btrim(p_motivo), '');
begin
  if not lida_interno.pode_gerir_termos() then
    raise exception 'Sem permissão para registrar termos' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('pendente', 'entregue', 'dispensado') then
    raise exception 'Estado inválido' using errcode = '22023';
  end if;
  if p_estado = 'dispensado' and (v_motivo is null or char_length(v_motivo) < 3) then
    raise exception 'Motivo da dispensa obrigatório' using errcode = '22023';
  end if;
  insert into public.presenca_termos (aprovado_id, estado, link_termo, dispensa_motivo)
  values (p_aprovado, p_estado,
          case when p_estado = 'entregue' then v_link end,
          case when p_estado = 'dispensado' then v_motivo end)
  on conflict (aprovado_id) do update
    set estado = excluded.estado, link_termo = excluded.link_termo, dispensa_motivo = excluded.dispensa_motivo;
end $$;

revoke all on function public.termos_lista(), public.termo_registrar(uuid, text, text, text) from public, anon;
grant execute on function public.termos_lista(), public.termo_registrar(uuid, text, text, text) to authenticated;

commit;

notify pgrst, 'reload schema';
