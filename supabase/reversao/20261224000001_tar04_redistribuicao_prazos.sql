-- Reversão da migration 20261224000001_tar04_redistribuicao_prazos.sql
-- Tira a função, o gatilho e as duas colunas. As tarefas e o histórico continuam; os registros
-- de repasse já gravados no histórico (acao = 'repassar') permanecem como texto.
-- Rode à mão no SQL Editor.
begin;

drop function if exists public.repassar_tarefa(uuid, uuid, text);
drop trigger if exists quadro_tarefas_limpa_repasse on public.quadro_tarefas;
drop function if exists lida_interno.limpa_repasse();
do $$
begin
  if to_regclass('public.quadro_tarefas') is not null then
    drop function if exists lida_interno.motivo_sem_repasse(uuid, public.quadro_tarefas, uuid);
  end if;
end $$;
alter table public.quadro_tarefas drop column if exists repassada_em;
alter table public.quadro_tarefas drop column if exists repassada_por;

commit;

notify pgrst, 'reload schema';
