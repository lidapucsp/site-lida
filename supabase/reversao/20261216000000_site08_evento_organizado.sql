-- Reversão da migration 20261216000000_site08_evento_organizado.sql
-- ATENÇÃO: os eventos marcados como "organizado pelo LIDA" ficam sem marca.
-- Os de participação e parceria não mudam. Rode à mão no SQL Editor.
begin;

update public.eventos set participacao_lida = null where participacao_lida = 'organizador';

alter table public.eventos drop constraint if exists eventos_participacao_lida_check;
alter table public.eventos add constraint eventos_participacao_lida_check
  check (participacao_lida in ('participante', 'parceiro'));

comment on column public.eventos.participacao_lida is
  'Participação do LIDA no evento: participante, parceiro ou null (evento geral)';

commit;

notify pgrst, 'reload schema';
