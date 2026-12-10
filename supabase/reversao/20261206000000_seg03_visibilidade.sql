-- Reversão da migration 20261206000000_seg03_visibilidade.sql
-- ATENÇÃO: volta a expor processos ocultos. Rode à mão no SQL Editor.
begin;

alter policy "Processos seletivos são públicos" on public.processos_seletivos using (true);
alter policy "Aprovados são públicos" on public.processo_seletivo_aprovados using (true);
alter policy "Compromissos são públicos" on public.processo_seletivo_compromissos using (true);
alter policy "Cronograma é público" on public.processo_seletivo_cronograma using (true);
alter policy "FAQs são públicos" on public.processo_seletivo_faqs using (true);
alter policy "Infos são públicas" on public.processo_seletivo_infos using (true);
alter policy "Requisitos são públicos" on public.processo_seletivo_requisitos using (true);
alter policy "Resultados anteriores são públicos" on public.processo_seletivo_resultados_anteriores using (true);

drop policy if exists "Admins podem ver todos os registros de eixos" on public.eixos;
drop policy if exists "Admins podem ver todos os registros de eventos" on public.eventos;
drop policy if exists "Admins podem ver todos os registros de publicacoes" on public.publicacoes;
drop policy if exists "Admins podem ver todos os registros de membros" on public.membros;
drop policy if exists "Admins podem ver todos os registros de calendario" on public.calendario;

commit;
