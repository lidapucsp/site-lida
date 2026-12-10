-- SITE-07: aba do calendário público (aula, oficina ou evento). Idempotente.
-- Só acrescenta uma coluna opcional; a coluna "tipo" e os dados existentes não mudam.
-- Vazio (null) = o site decide a aba pelo tipo (ver src/lib/calendario.ts).
-- As regras de acesso (RLS) da tabela não mudam.
-- Reversão: supabase/reversao/20261210000001_site07_categoria_calendario.sql
begin;

alter table public.calendario add column if not exists categoria text;

alter table public.calendario drop constraint if exists calendario_categoria_check;
alter table public.calendario add constraint calendario_categoria_check
  check (categoria in ('aula', 'oficina', 'evento'));

comment on column public.calendario.categoria is
  'Aba no calendário público: aula, oficina, evento ou null (definida pelo tipo)';

commit;

notify pgrst, 'reload schema';
