-- Reversão da migration 20261210000000_site06_participacao_eventos.sql
-- ATENÇÃO: apaga as classificações já feitas. Rode à mão no SQL Editor.
begin;

alter table public.eventos drop column if exists participacao_lida;

commit;

notify pgrst, 'reload schema';
