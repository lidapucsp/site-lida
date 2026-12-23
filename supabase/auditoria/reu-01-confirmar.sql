-- REU-01: confere a migration 20261222000000_reu01_reunioes_internas.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'a tabela existe com RLS ligado' as item,
    coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.reunioes_internas')), false) as ok
  union all
  select 2, 'as 5 regras existem, todas só para usuário logado',
    (select count(*) = 5 and bool_and(roles = '{authenticated}')
     from pg_policies where schemaname = 'public' and tablename = 'reunioes_internas'
       and policyname in ('Reuniões: cargo vê abertas', 'Reuniões: diretoria vê todas', 'Reuniões: diretoria cria',
                          'Reuniões: diretoria edita', 'Reuniões: presidência apaga'))
  union all
  select 3, 'nenhuma regra além dessas 5',
    (select count(*) = 5 from pg_policies where schemaname = 'public' and tablename = 'reunioes_internas')
  union all
  select 4, 'cada regra usa a função certa (ver, editar, apagar)',
    (select count(*) = 5 from pg_policies where schemaname = 'public' and tablename = 'reunioes_internas'
       and ((policyname = 'Reuniões: cargo vê abertas' and cmd = 'SELECT' and qual like '%reunioes_ve%' and qual like '%restrita%')
         or (policyname = 'Reuniões: diretoria vê todas' and cmd = 'SELECT' and qual like '%reunioes_edita%')
         or (policyname = 'Reuniões: diretoria cria' and cmd = 'INSERT' and with_check like '%reunioes_edita%')
         or (policyname = 'Reuniões: diretoria edita' and cmd = 'UPDATE' and qual like '%reunioes_edita%' and with_check like '%reunioes_edita%')
         or (policyname = 'Reuniões: presidência apaga' and cmd = 'DELETE' and qual like '%reunioes_apaga%')))
  union all
  select 5, 'visitante (anon) não tem nenhum acesso à tabela',
    not (has_table_privilege('anon', 'public.reunioes_internas', 'select')
      or has_table_privilege('anon', 'public.reunioes_internas', 'insert')
      or has_table_privilege('anon', 'public.reunioes_internas', 'update')
      or has_table_privilege('anon', 'public.reunioes_internas', 'delete'))
  union all
  select 6, 'as 4 funções existem, protegidas, com search_path fixo; visitante não executa; logado executa só as 3 reunioes_* (a de apoio não)',
    (select count(*) = 4
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute') = (p.proname <> 'eh_diretor_de_alguma_area'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'lida_interno'
       and p.proname in ('eh_diretor_de_alguma_area', 'reunioes_ve', 'reunioes_edita', 'reunioes_apaga'))
  union all
  select 8, 'anexos: o banco só aceita lista de objetos com url http(s)',
    exists (select 1 from pg_constraint where conrelid = to_regclass('public.reunioes_internas')
            and contype = 'c' and pg_get_constraintdef(oid) like '%jsonb_path_exists%')
  union all
  select 7, 'o gatilho que carimba quem criou existe',
    exists (select 1 from pg_trigger where tgrelid = to_regclass('public.reunioes_internas')
            and tgname = 'reunioes_internas_carimba' and not tgisinternal)
) t
order by ordem;
