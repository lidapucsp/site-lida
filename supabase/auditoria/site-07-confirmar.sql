-- SITE-07: confere a migration 20261210000001_site07_categoria_calendario.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'calendario.categoria existe (texto, opcional)' as item,
    exists (select 1 from information_schema.columns
            where table_schema = 'public' and table_name = 'calendario'
              and column_name = 'categoria' and data_type = 'text'
              and is_nullable = 'YES') as ok
  union all
  select 2, 'só aceita aula, oficina ou evento',
    exists (select 1 from pg_constraint
            where conrelid = 'public.calendario'::regclass and conname = 'calendario_categoria_check'
              and pg_get_constraintdef(oid) like '%aula%'
              and pg_get_constraintdef(oid) like '%oficina%'
              and pg_get_constraintdef(oid) like '%evento%')
) t
order by ordem;
