-- Reversão da migration 20261210000003_tar02_quadro_tarefas.sql
-- ATENÇÃO: apaga todas as tarefas do quadro novo e o histórico.
-- As tabelas "tarefas" e "tarefas_ecossistema" não são tocadas.
-- Rode à mão no SQL Editor.
begin;

drop function if exists public.criar_tarefas(text, text, text, uuid, text, date, text, boolean);
drop function if exists public.mover_tarefa(uuid, text, uuid, text);
drop function if exists public.editar_tarefa(uuid, text, text, date, text, uuid);
drop function if exists public.excluir_tarefa(uuid);
drop function if exists public.arquivar_tarefa(uuid);
drop function if exists public.restaurar_tarefa(uuid);

do $$
begin
  if to_regclass('public.quadro_tarefas') is not null then
    drop function if exists lida_interno.tarefa_para_alterar(uuid);
    drop function if exists lida_interno.pode_excluir(uuid, public.quadro_tarefas);
    drop function if exists lida_interno.acoes(uuid, public.quadro_tarefas);
    drop function if exists lida_interno.revisores(public.quadro_tarefas);
  end if;
end $$;

drop table if exists public.quadro_tarefas_historico;
drop table if exists public.quadro_tarefas;

drop function if exists lida_interno.pode_ver_tarefa(uuid, text, text, uuid, uuid);
drop function if exists lida_interno.area_principal(uuid);

commit;

notify pgrst, 'reload schema';
