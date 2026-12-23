-- TAR-07: confere a migration 20261227000001_tar07_aviso_email.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'pode_avisar_tarefa existe, protegida; visitante não executa, logado executa' as item,
    (select count(*) = 1
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pode_avisar_tarefa') as ok
  union all
  select 2, 'reservar_aviso_tarefa e cancelar_aviso_tarefa: só o service_role executa (nem visitante nem logado)',
    (select count(*) = 2
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and not has_function_privilege('authenticated', p.oid, 'execute')
                    and has_function_privilege('service_role', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname in ('reservar_aviso_tarefa', 'cancelar_aviso_tarefa'))
  union all
  select 3, 'a função de checagem interna não é executável por visitante nem por logado',
    (select count(*) = 1
       and bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'lida_interno'::regnamespace and p.proname = 'aviso_tarefa_conferir')
  union all
  select 4, 'o histórico continua somente leitura pela API (sem insert/update/delete para logado)',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name = 'quadro_tarefas_historico'
                  and grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT')
) t
order by ordem;
