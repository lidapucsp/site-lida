-- REU-02: confere a migration 20261223000000_reu02_participantes_encaminhamentos.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'as duas colunas novas existem, com valor padrão vazio' as item,
    (select count(*) = 2 from information_schema.columns
     where table_schema = 'public' and table_name = 'reunioes_internas'
       and column_name in ('participantes_ids', 'encaminhamentos_lista') and is_nullable = 'NO' and column_default is not null) as ok
  union all
  select 2, 'os dois CHECK existem',
    (select count(*) = 2 from pg_constraint where conrelid = to_regclass('public.reunioes_internas')
       and conname in ('reunioes_participantes_ids_ok', 'reunioes_encaminhamentos_lista_ok'))
  union all
  select 3, 'a função de pessoas existe, protegida; visitante não executa, logado executa',
    (select count(*) = 1
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pessoas_para_reunioes')
  union all
  select 4, 'a função devolve só id e nome',
    (select pg_get_function_result(p.oid) = 'TABLE(id uuid, nome text)'
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pessoas_para_reunioes')
  union all
  select 5, 'as regras da REU-01 continuam as mesmas 5',
    (select count(*) = 5 from pg_policies where schemaname = 'public' and tablename = 'reunioes_internas')
) t
order by ordem;
