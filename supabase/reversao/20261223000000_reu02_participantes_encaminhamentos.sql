-- Reversão da migration 20261223000000_reu02_participantes_encaminhamentos.sql
-- ATENÇÃO: apaga as colunas participantes_ids e encaminhamentos_lista (pessoas escolhidas e encaminhamentos
-- estruturados). O texto antigo de encaminhamentos e o resto da REU-01 ficam. Rode à mão no SQL Editor.
begin;

drop function if exists public.pessoas_para_reunioes();
alter table public.reunioes_internas drop constraint if exists reunioes_participantes_ids_ok;
alter table public.reunioes_internas drop constraint if exists reunioes_encaminhamentos_lista_ok;
alter table public.reunioes_internas drop column if exists participantes_ids;
alter table public.reunioes_internas drop column if exists encaminhamentos_lista;

commit;
