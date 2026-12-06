-- SEG-03 (aplicar depois da 20261205000001). Idempotente.
-- Reversão: supabase/reversao/20261206000000_seg03_visibilidade.sql
begin;

-- 1) Processo seletivo oculto (exibir_site diferente de true) deixa de ser público.
--    "ativo = false" com "exibir_site = true" são os processos anteriores: continuam públicos.
--    Admins veem tudo pelas regras "Admins podem gerenciar ...", que não mudam.
alter policy "Processos seletivos são públicos" on public.processos_seletivos
  using (exibir_site = true);

alter policy "Aprovados são públicos" on public.processo_seletivo_aprovados
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_aprovados.processo_id and p.exibir_site = true));

alter policy "Compromissos são públicos" on public.processo_seletivo_compromissos
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_compromissos.processo_id and p.exibir_site = true));

alter policy "Cronograma é público" on public.processo_seletivo_cronograma
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_cronograma.processo_id and p.exibir_site = true));

alter policy "FAQs são públicos" on public.processo_seletivo_faqs
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_faqs.processo_id and p.exibir_site = true));

alter policy "Infos são públicas" on public.processo_seletivo_infos
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_infos.processo_id and p.exibir_site = true));

alter policy "Requisitos são públicos" on public.processo_seletivo_requisitos
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_requisitos.processo_id and p.exibir_site = true));

alter policy "Resultados anteriores são públicos" on public.processo_seletivo_resultados_anteriores
  using (exists (select 1 from public.processos_seletivos p
                 where p.id = processo_seletivo_resultados_anteriores.processo_id and p.exibir_site = true));

-- 2) Admin precisa enxergar itens inativos: sem isso o banco recusa a desativação
--    (a linha nova ficaria invisível para quem a alterou).
drop policy if exists "Admins podem ver todos os registros de eixos" on public.eixos;
create policy "Admins podem ver todos os registros de eixos" on public.eixos
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Admins podem ver todos os registros de eventos" on public.eventos;
create policy "Admins podem ver todos os registros de eventos" on public.eventos
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Admins podem ver todos os registros de publicacoes" on public.publicacoes;
create policy "Admins podem ver todos os registros de publicacoes" on public.publicacoes
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Admins podem ver todos os registros de membros" on public.membros;
create policy "Admins podem ver todos os registros de membros" on public.membros
  for select to authenticated using (public.is_admin(auth.uid()));

drop policy if exists "Admins podem ver todos os registros de calendario" on public.calendario;
create policy "Admins podem ver todos os registros de calendario" on public.calendario
  for select to authenticated using (public.is_admin(auth.uid()));

commit;
