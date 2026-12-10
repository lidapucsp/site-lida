-- SITE-06: marca os eventos em que o LIDA participou ou foi parceiro. Idempotente.
-- Só acrescenta uma coluna opcional; o site que já está no ar ignora o campo.
-- Vazio (null) = evento geral. As regras de acesso (RLS) da tabela não mudam.
-- Reversão: supabase/reversao/20261210000000_site06_participacao_eventos.sql
begin;

alter table public.eventos add column if not exists participacao_lida text;

alter table public.eventos drop constraint if exists eventos_participacao_lida_check;
alter table public.eventos add constraint eventos_participacao_lida_check
  check (participacao_lida in ('participante', 'parceiro'));

comment on column public.eventos.participacao_lida is
  'Participação do LIDA no evento: participante, parceiro ou null (evento geral)';

commit;

notify pgrst, 'reload schema';
