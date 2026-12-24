-- PRES-01: confere a migration 20261222000001_pres01_presenca.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true. (Depois do DOC-01a, as regras do termo usam pode_gerir_termos.)
select * from (
  select 1 as ordem, 'as 2 tabelas existem com RLS ligada' as item,
    (select count(*) = 2 and bool_and(c.relrowsecurity)
     from pg_class c where c.relnamespace = 'public'::regnamespace
       and c.relname in ('presencas', 'presenca_termos')) as ok
  union all
  select 2, 'visitante (anon) não tem nenhum acesso às tabelas',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name in ('presencas', 'presenca_termos')
                  and grantee in ('anon', 'PUBLIC'))
  union all
  select 3, 'logado só lê e apaga presença, e insere apenas as 2 chaves (quem/quando não vêm do cliente)',
    exists (select 1 from information_schema.role_table_grants where table_name = 'presencas'
            and grantee = 'authenticated' and privilege_type = 'DELETE')
    and not exists (select 1 from information_schema.role_table_grants where table_name = 'presencas'
                    and grantee = 'authenticated' and privilege_type in ('UPDATE', 'TRUNCATE'))
    and (select array_agg(column_name::text order by column_name) = array['aprovado_id', 'calendario_id']
         from information_schema.column_privileges
         where table_name = 'presencas' and grantee = 'authenticated' and privilege_type = 'INSERT')
  union all
  select 4, 'as 6 regras existem, só para logados, e usam as funções de cargo',
    (select count(*) = 6 and bool_and(roles = '{authenticated}'
        and coalesce(qual, with_check) ~ 'pode_(ver_presenca|marcar_presenca|gerir_termos)')
     from pg_policies where schemaname = 'public' and tablename in ('presencas', 'presenca_termos'))
  union all
  select 5, 'ver usa pode_ver_presenca; marcar e desmarcar usam pode_marcar_presenca',
    (select bool_and(case when cmd = 'SELECT' then qual ~ 'pode_(ver_presenca|gerir_termos)'
                          else coalesce(qual, with_check) ~ 'pode_(marcar_presenca|gerir_termos)' end)
     from pg_policies where schemaname = 'public' and tablename in ('presencas', 'presenca_termos'))
  union all
  select 6, 'as funções existem, protegidas, com search_path fixo; visitante não executa, logado executa',
    (select count(*) = 5
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'lida_interno' and p.proname in ('pode_ver_presenca', 'pode_marcar_presenca', 've_turma_oculta'))
        or (n.nspname = 'public' and p.proname in ('presenca_turmas', 'presenca_alunos')))
  union all
  select 7, 'as tabelas guardam só chaves e carimbo: nenhuma coluna de nome, e-mail ou telefone',
    not exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name in ('presencas', 'presenca_termos')
                  and column_name in ('nome', 'email', 'telefone', 'whatsapp'))
  union all
  select 8, 'gatilhos de validação (encontro, época, turma publicada) e de carimbo existem',
    (select count(*) = 3 from pg_trigger where not tgisinternal
       and tgname in ('presencas_valida', 'presenca_termos_valida', 'presencas_carimbo'))
    and to_regprocedure('public.presenca_valida()') is not null
  union all
  select 9, 'o logado só atualiza assinado e o link do termo (a chave não muda)',
    (select array_agg(column_name::text order by column_name) = array['assinado', 'link_termo']
     from information_schema.column_privileges
     where table_name = 'presenca_termos' and grantee = 'authenticated' and privilege_type = 'UPDATE')
  union all
  select 10, 'link do termo: só http(s) (constraint no banco)',
    exists (select 1 from pg_constraint where conname = 'presenca_termos_link_http'
            and conrelid = 'public.presenca_termos'::regclass and pg_get_constraintdef(oid) like '%https?%')
) t order by ordem;
