-- SITE-06: confere a migration 20261210000000_site06_participacao_eventos.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'eventos.participacao_lida existe (texto, opcional)' as item,
    exists (select 1 from information_schema.columns
            where table_schema = 'public' and table_name = 'eventos'
              and column_name = 'participacao_lida' and data_type = 'text'
              and is_nullable = 'YES') as ok
  union all
  select 2, 'só aceita participante ou parceiro',
    exists (select 1 from pg_constraint
            where conrelid = 'public.eventos'::regclass and conname = 'eventos_participacao_lida_check'
              and pg_get_constraintdef(oid) like '%participante%'
              and pg_get_constraintdef(oid) like '%parceiro%')
) t
order by ordem;
