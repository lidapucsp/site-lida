-- HIST-02: confere a migration 20261227000002_hist02_historico.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'as duas funções existem' as item,
    (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname in ('historico_turmas', 'historico_pessoas')) as ok
  union all
  select 2, 'visitante (anon) não executa as funções',
    (select not bool_or(has_function_privilege('anon', f, 'execute'))
     from unnest(array['public.historico_turmas()', 'public.historico_pessoas()']) f)
  union all
  select 3, 'quem está logado executa as funções',
    (select bool_and(has_function_privilege('authenticated', f, 'execute'))
     from unnest(array['public.historico_turmas()', 'public.historico_pessoas()']) f)
  union all
  select 4, 'as funções têm search_path fixo e rodam como dono (security definer)',
    (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname in ('historico_turmas', 'historico_pessoas') and p.prosecdef
       and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
  union all
  select 5, 'nenhuma tabela nova nem regra nova (a HIST-02 só acrescenta funções): HIST-03 intacta',
    (select count(*) = 4 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity
       and c.relname in ('turmas', 'turma_membros', 'acessos_extras', 'acesso_config'))
) c
order by ordem;
