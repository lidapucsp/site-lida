-- Reversão da migration 20261210000001_site07_categoria_calendario.sql
-- ATENÇÃO: apaga as abas escolhidas à mão (o site volta a decidir pelo tipo).
-- Rode à mão no SQL Editor.
begin;

alter table public.calendario drop column if exists categoria;

commit;

notify pgrst, 'reload schema';
