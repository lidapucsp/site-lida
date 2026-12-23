-- TAR-04: confere a migration 20261224000001_tar04_redistribuicao_prazos.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'as colunas repassada_por e repassada_em existem' as item,
    (select count(*) = 2 from information_schema.columns
     where table_schema = 'public' and table_name = 'quadro_tarefas'
       and column_name in ('repassada_por', 'repassada_em')) as ok
  union all
  select 2, 'repassar_tarefa existe, protegida; visitante não executa, logado executa',
    (select count(*) = 1
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'repassar_tarefa')
  union all
  select 3, 'o gatilho que limpa o repasse existe',
    (select count(*) = 1 from pg_trigger
     where tgrelid = to_regclass('public.quadro_tarefas') and tgname = 'quadro_tarefas_limpa_repasse' and not tgisinternal)
  union all
  select 4, 'a tabela continua somente leitura pela API (sem insert/update/delete para logado)',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name = 'quadro_tarefas'
                  and grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT')
  union all
  select 5, 'a função de checagem interna não é executável por visitante',
    (select count(*) = 1 and bool_and(not has_function_privilege('anon', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'lida_interno'::regnamespace and p.proname = 'motivo_sem_repasse')
) t
order by ordem;
