-- MAIL-02: confere a migration 20261224000002_mail02_envio.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'a tabela envios_email existe com RLS ligada' as item,
    (select coalesce(bool_and(c.relrowsecurity), false) and count(*) = 1
     from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = 'envios_email') as ok
  union all
  select 2, 'visitante (anon) não tem nenhum acesso',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name = 'envios_email' and grantee in ('anon', 'PUBLIC'))
  union all
  select 3, 'quem está logado só pode ler (nenhuma escrita pelo navegador)',
    (select coalesce(array_agg(privilege_type::text order by privilege_type) = array['SELECT'], false)
     from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'envios_email' and grantee = 'authenticated')
  union all
  select 4, 'existe 1 regra, só de leitura',
    (select count(*) = 1 and bool_and(cmd = 'SELECT') from pg_policies
     where schemaname = 'public' and tablename = 'envios_email')
  union all
  select 5, 'as colunas do log existem',
    (select count(*) = 14 from information_schema.columns
     where table_schema = 'public' and table_name = 'envios_email')
  union all
  select 6, 'não há coluna para guardar o texto do e-mail',
    not exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'envios_email'
                  and column_name in ('mensagem', 'html', 'texto', 'campos', 'corpo'))
  union all
  select 7, 'a função da regra existe, protegida; visitante não executa, logado executa',
    (select count(*) = 1
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'lida_interno'::regnamespace and p.proname = 'envios_email_le')
) t
order by ordem;
