-- PERM-05: diretor e colaborador de cada área editam o conteúdo do site da sua área.
-- Idempotente. Só ACRESCENTA regras: as de admin (profiles.is_admin) e as de leitura
-- pública, itens ocultos e soft delete (SEG-02/SEG-03) continuam exatamente como estão.
-- Depende de 20261210000002_perm02_areas_cargos.sql.
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261217000000_perm05_edicao_por_area.sql
--
-- Quem edita o quê:
--   marketing       eventos, publicacoes
--   academico       calendario, aulas (reuniões), materiais
--   administrativo  membros (equipe da página Sobre), processos_seletivos e as 7 processo_seletivo_*
--   admin e presidente (cargos): todas as de cima e também eixos
-- Continuam só do admin atual (is_admin): comunicados, contatos, contas (manage-users).
begin;

-- Pré-condições: se alguma falhar, nada é alterado.
do $$
declare t text;
begin
  if to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.da_area(uuid,text)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
  foreach t in array array['eixos', 'eventos', 'publicacoes', 'calendario', 'aulas', 'materiais',
      'membros', 'processos_seletivos', 'processo_seletivo_infos', 'processo_seletivo_requisitos',
      'processo_seletivo_compromissos', 'processo_seletivo_cronograma', 'processo_seletivo_faqs',
      'processo_seletivo_resultados_anteriores', 'processo_seletivo_aprovados'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Tabela public.% não encontrada', t;
    end if;
  end loop;
end $$;

-- ============================================================
-- 1) Função: a pessoa logada edita o conteúdo desta área?
-- Sem parâmetro de pessoa: só responde sobre quem está chamando (auth.uid()),
-- então não serve para espiar o cargo dos outros.
-- Admin e presidente (cargos) valem para qualquer área. Colaborador e diretor,
-- só para a própria. Quem não tem cargo: falso.
-- ============================================================

create or replace function lida_interno.edita_conteudo(p_area text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and p_area is not null
     and (lida_interno.eh_gestor_geral(auth.uid())
          or lida_interno.da_area(auth.uid(), p_area))
$$;

-- admin e presidente (para o que não é de nenhuma área, como os eixos)
create or replace function lida_interno.edita_conteudo_geral()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and lida_interno.eh_gestor_geral(auth.uid())
$$;

revoke all on function lida_interno.edita_conteudo(text), lida_interno.edita_conteudo_geral()
  from public, anon;
grant execute on function lida_interno.edita_conteudo(text), lida_interno.edita_conteudo_geral()
  to authenticated;

-- ============================================================
-- 2) Regras de escrita por tabela
-- "for all" vale também para leitura: quem edita precisa ver os itens ocultos
-- (senão o banco recusa desativar um item). As regras atuais seguem valendo.
-- ============================================================

-- Marketing
drop policy if exists "Área edita eventos" on public.eventos;
create policy "Área edita eventos" on public.eventos
  for all to authenticated
  using (lida_interno.edita_conteudo('marketing'))
  with check (lida_interno.edita_conteudo('marketing'));

drop policy if exists "Área edita publicacoes" on public.publicacoes;
create policy "Área edita publicacoes" on public.publicacoes
  for all to authenticated
  using (lida_interno.edita_conteudo('marketing'))
  with check (lida_interno.edita_conteudo('marketing'));

-- Acadêmico
drop policy if exists "Área edita calendario" on public.calendario;
create policy "Área edita calendario" on public.calendario
  for all to authenticated
  using (lida_interno.edita_conteudo('academico'))
  with check (lida_interno.edita_conteudo('academico'));

drop policy if exists "Área edita aulas" on public.aulas;
create policy "Área edita aulas" on public.aulas
  for all to authenticated
  using (lida_interno.edita_conteudo('academico'))
  with check (lida_interno.edita_conteudo('academico'));

drop policy if exists "Área edita materiais" on public.materiais;
create policy "Área edita materiais" on public.materiais
  for all to authenticated
  using (lida_interno.edita_conteudo('academico'))
  with check (lida_interno.edita_conteudo('academico'));

-- Administrativo
drop policy if exists "Área edita membros" on public.membros;
create policy "Área edita membros" on public.membros
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processos seletivos" on public.processos_seletivos;
create policy "Área edita processos seletivos" on public.processos_seletivos
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_infos" on public.processo_seletivo_infos;
create policy "Área edita processo_seletivo_infos" on public.processo_seletivo_infos
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_requisitos" on public.processo_seletivo_requisitos;
create policy "Área edita processo_seletivo_requisitos" on public.processo_seletivo_requisitos
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_compromissos" on public.processo_seletivo_compromissos;
create policy "Área edita processo_seletivo_compromissos" on public.processo_seletivo_compromissos
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_cronograma" on public.processo_seletivo_cronograma;
create policy "Área edita processo_seletivo_cronograma" on public.processo_seletivo_cronograma
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_faqs" on public.processo_seletivo_faqs;
create policy "Área edita processo_seletivo_faqs" on public.processo_seletivo_faqs
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_resultados_anteriores" on public.processo_seletivo_resultados_anteriores;
create policy "Área edita processo_seletivo_resultados_anteriores" on public.processo_seletivo_resultados_anteriores
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

drop policy if exists "Área edita processo_seletivo_aprovados" on public.processo_seletivo_aprovados;
create policy "Área edita processo_seletivo_aprovados" on public.processo_seletivo_aprovados
  for all to authenticated
  using (lida_interno.edita_conteudo('administrativo'))
  with check (lida_interno.edita_conteudo('administrativo'));

-- Eixos: só admin e presidente (cargos). Nenhuma área edita.
drop policy if exists "Admin e presidência editam eixos" on public.eixos;
create policy "Admin e presidência editam eixos" on public.eixos
  for all to authenticated
  using (lida_interno.edita_conteudo_geral())
  with check (lida_interno.edita_conteudo_geral());

commit;

notify pgrst, 'reload schema';
