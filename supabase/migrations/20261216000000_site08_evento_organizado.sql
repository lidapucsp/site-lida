-- SITE-08: acrescenta a marca "organizado pelo LIDA" em eventos.participacao_lida. Idempotente.
-- Precisa da coluna do SITE-06. Só amplia a lista de valores aceitos; nenhum dado muda.
-- Depois desta, não rode a do SITE-06 de novo: ela volta a aceitar só dois valores.
-- Reversão: supabase/reversao/20261216000000_site08_evento_organizado.sql
begin;

alter table public.eventos drop constraint if exists eventos_participacao_lida_check;
alter table public.eventos add constraint eventos_participacao_lida_check
  check (participacao_lida in ('organizador', 'participante', 'parceiro'));

comment on column public.eventos.participacao_lida is
  'Relação do LIDA com o evento: organizador, participante, parceiro ou null (evento geral)';

commit;

notify pgrst, 'reload schema';
