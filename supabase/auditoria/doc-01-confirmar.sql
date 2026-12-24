-- DOC-01a: confere a migration 20261228000000_doc01_termos.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'as 3 colunas novas existem em presenca_termos' as item,
    (select count(*) = 3 from information_schema.columns where table_schema = 'public'
       and table_name = 'presenca_termos' and column_name in ('estado', 'entregue_em', 'dispensa_motivo')) as ok
  union all
  select 2, 'estado só aceita pendente, entregue ou dispensado; dispensa exige motivo (constraints)',
    (select count(*) = 2 from pg_constraint where conrelid = 'public.presenca_termos'::regclass
       and conname in ('presenca_termos_estado_ok', 'presenca_termos_motivo_ok'))
  union all
  select 3, 'o logado NÃO escreve nas colunas novas (só pela função termo_registrar)',
    not exists (select 1 from information_schema.column_privileges
                where table_name = 'presenca_termos' and grantee in ('authenticated', 'anon', 'PUBLIC')
                  and privilege_type in ('INSERT', 'UPDATE')
                  and column_name in ('estado', 'entregue_em', 'dispensa_motivo'))
  union all
  select 4, 'as 3 regras do termo usam pode_gerir_termos (só Administrativo, presidente e admin)',
    (select count(*) = 3 and bool_and(roles = '{authenticated}' and coalesce(qual, with_check) like '%pode_gerir_termos%')
     from pg_policies where schemaname = 'public' and tablename = 'presenca_termos')
  union all
  select 5, 'as funções existem, com search_path fixo; visitante não executa, logado executa',
    (select count(*) = 3
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'lida_interno' and p.proname = 'pode_gerir_termos')
        or (n.nspname = 'public' and p.proname in ('termos_lista', 'termo_registrar')))
  union all
  select 6, 'gatilho que mantém assinado e estado de acordo existe',
    exists (select 1 from pg_trigger where not tgisinternal and tgname = 'presenca_termos_sincroniza')
  union all
  select 7, 'ninguém ficou com estado incoerente (assinado x entregue)',
    not exists (select 1 from public.presenca_termos where assinado is distinct from (estado = 'entregue'))
  union all
  select 9, 'link do termo: só https (constraint no banco, validada)',
    exists (select 1 from pg_constraint where conname = 'presenca_termos_link_http' and convalidated
            and conrelid = 'public.presenca_termos'::regclass and pg_get_constraintdef(oid) like '%https://%'
            and pg_get_constraintdef(oid) not like '%https?%')
  union all
  select 8, 'a tabela segue sem nome, e-mail ou telefone',
    not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'presenca_termos'
                  and column_name in ('nome', 'email', 'telefone', 'whatsapp'))
) t order by ordem;
