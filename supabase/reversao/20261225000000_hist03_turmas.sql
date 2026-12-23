-- Reversão da migration 20261225000000_hist03_turmas.sql
-- ATENÇÃO: apaga as turmas, os vínculos conta-turma (trabalho de conferência), os acessos extras e a coluna turma_id
-- de aulas e materiais. Faça backup antes (OPS-05). Devolve a leitura aberta a todo logado em aulas, materiais e perfis.
-- Rode à mão no SQL Editor.
begin;

-- leitura como era (ativos para todo logado; perfis para todo logado)
drop policy if exists "Membro vê aulas da turma" on public.aulas;
drop policy if exists "Membro vê materiais da turma" on public.materiais;
drop policy if exists "Perfis: própria turma ou cargo" on public.profiles;

create policy "Membros podem ver aulas ativas" on public.aulas for select to authenticated using (ativo = true);
create policy "Membros podem ver materiais ativos" on public.materiais for select to authenticated using (ativo = true);
create policy "Perfis visíveis para logados" on public.profiles for select to authenticated using (true);

drop function if exists public.classificar_conteudo(text, uuid, date, date);
drop function if exists public.sugerir_vinculos(uuid);

drop table if exists public.acessos_extras;
drop table if exists public.turma_membros;
alter table public.aulas drop column if exists turma_id;
alter table public.materiais drop column if exists turma_id;
drop table if exists public.acesso_config;
drop table if exists public.turmas;

drop function if exists public.hist_carimbo();
drop function if exists lida_interno.ve_conteudo(uuid, text, uuid);
drop function if exists lida_interno.ve_perfil(uuid);
drop function if exists lida_interno.filtro_ligado();
drop function if exists lida_interno.altera_filtro();
drop function if exists lida_interno.concede_acesso();
drop function if exists lida_interno.gerencia_turmas();
drop function if exists lida_interno.nome_semelhanca(text, text);
drop function if exists lida_interno.nome_palavras(text);
drop function if exists lida_interno.politica_aberta(text);

commit;

notify pgrst, 'reload schema';
