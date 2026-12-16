-- SITE-08: confere a migration 20261216000000_site08_evento_organizado.sql. SOMENTE LEITURA.
-- A linha deve mostrar ok = true.
select 'eventos.participacao_lida aceita organizador, participante e parceiro' as item,
  exists (select 1 from pg_constraint
          where conrelid = 'public.eventos'::regclass and conname = 'eventos_participacao_lida_check'
            and pg_get_constraintdef(oid) like '%organizador%'
            and pg_get_constraintdef(oid) like '%participante%'
            and pg_get_constraintdef(oid) like '%parceiro%') as ok;
