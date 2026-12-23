-- Reversão da migration 20261227000001_tar07_aviso_email.sql
-- Tira só as três funções novas. Os registros 'avisar_email' já gravados no histórico das tarefas ficam
-- (o histórico mostra o código da ação). Antes, desfaça a publicação da função send-email nova.
begin;

drop function if exists public.pode_avisar_tarefa(uuid);
drop function if exists public.reservar_aviso_tarefa(uuid, uuid);
drop function if exists public.cancelar_aviso_tarefa(bigint);
drop function if exists lida_interno.aviso_tarefa_conferir(uuid, uuid, boolean);

commit;

notify pgrst, 'reload schema';
