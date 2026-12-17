-- Reversão da migration 20261217000000_perm05_edicao_por_area.sql
-- Tira só as regras novas: volta a editar o conteúdo apenas quem é admin (is_admin).
-- Nenhum dado é alterado. Rode à mão no SQL Editor.
begin;

drop policy if exists "Área edita eventos" on public.eventos;
drop policy if exists "Área edita publicacoes" on public.publicacoes;
drop policy if exists "Área edita calendario" on public.calendario;
drop policy if exists "Área edita aulas" on public.aulas;
drop policy if exists "Área edita materiais" on public.materiais;
drop policy if exists "Área edita membros" on public.membros;
drop policy if exists "Área edita processos seletivos" on public.processos_seletivos;
drop policy if exists "Área edita processo_seletivo_infos" on public.processo_seletivo_infos;
drop policy if exists "Área edita processo_seletivo_requisitos" on public.processo_seletivo_requisitos;
drop policy if exists "Área edita processo_seletivo_compromissos" on public.processo_seletivo_compromissos;
drop policy if exists "Área edita processo_seletivo_cronograma" on public.processo_seletivo_cronograma;
drop policy if exists "Área edita processo_seletivo_faqs" on public.processo_seletivo_faqs;
drop policy if exists "Área edita processo_seletivo_resultados_anteriores" on public.processo_seletivo_resultados_anteriores;
drop policy if exists "Área edita processo_seletivo_aprovados" on public.processo_seletivo_aprovados;
drop policy if exists "Admin e presidência editam eixos" on public.eixos;

drop function if exists lida_interno.edita_conteudo(text);
drop function if exists lida_interno.edita_conteudo_geral();

commit;

notify pgrst, 'reload schema';
