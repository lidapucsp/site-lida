-- Reversão da migration 20261222000001_pres01_presenca.sql
-- ATENÇÃO: apaga todas as presenças e termos já marcados (as tabelas são removidas).
-- Faça antes um backup, por exemplo: select * from public.presencas; select * from public.presenca_termos;
-- Rode à mão no SQL Editor. Nenhuma tabela antiga é alterada.
begin;

drop function if exists public.presenca_turmas();
drop function if exists public.presenca_alunos(uuid);
drop table if exists public.presencas;
drop table if exists public.presenca_termos;
drop function if exists public.presenca_carimbo();
drop function if exists public.presenca_valida();
drop function if exists lida_interno.ve_turma_oculta();
drop function if exists lida_interno.pode_ver_presenca();
drop function if exists lida_interno.pode_marcar_presenca();

commit;

notify pgrst, 'reload schema';
