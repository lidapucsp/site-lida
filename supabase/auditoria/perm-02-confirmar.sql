-- PERM-02 / TAR-02: confere as migrations 20261210000002 e 20261210000003. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
with novas(nome) as (
  values ('areas'), ('pessoas_cargos'), ('quadro_tarefas'), ('quadro_tarefas_historico')
),
rpc(nome) as (
  values ('criar_tarefas'), ('mover_tarefa'), ('editar_tarefa'),
         ('arquivar_tarefa'), ('restaurar_tarefa'), ('excluir_tarefa')
)
select * from (
  select 1 as ordem, 'as 4 tabelas novas existem com RLS ligado' as item,
    (select count(*) = 4 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname in (select nome from novas) and c.relrowsecurity) as ok
  union all
  select 2, 'as 5 áreas estão cadastradas',
    (select count(*) = 5 from public.areas
     where id in ('marketing', 'academico', 'administrativo', 'tecnologia', 'parcerias'))
  union all
  select 3, 'visitante não tem nenhum acesso às tabelas novas',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name in (select nome from novas)
                  and grantee in ('anon', 'PUBLIC'))
  union all
  select 4, 'tarefas e histórico são somente leitura pela API',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public'
                  and table_name in ('quadro_tarefas', 'quadro_tarefas_historico')
                  and grantee = 'authenticated' and privilege_type <> 'SELECT')
    and not exists (select 1 from information_schema.column_privileges
                    where table_schema = 'public'
                      and table_name in ('quadro_tarefas', 'quadro_tarefas_historico')
                      and grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT')
  union all
  select 5, 'cargos: só admin e presidência alteram; o de admin, só admin',
    -- uma única regra de escrita: qualquer outra (como a antiga) abriria o cargo de admin
    (select count(*) = 1
       and coalesce(bool_and(
             qual like '%pode_gerenciar_cargos%' and qual like '%pode_gerenciar_admin%'
             and with_check like '%pode_gerenciar_cargos%'
             and with_check like '%pode_gerenciar_admin%'), false)
     from pg_policies where schemaname = 'public'
       and tablename = 'pessoas_cargos' and cmd <> 'SELECT')
    and not exists (select 1 from pg_policies where schemaname = 'public'
                    and tablename = 'pessoas_cargos' and policyname = 'Admin gerencia cargos')
  union all
  select 6, 'tarefas: a única regra é a de leitura por cargo',
    (select count(*) = 1 and bool_and(cmd = 'SELECT' and qual like '%pode_ver_tarefa%')
     from pg_policies where schemaname = 'public' and tablename = 'quadro_tarefas')
  union all
  select 7, 'as 6 funções existem, protegidas e com search_path fixo',
    (select count(*) = 6 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in (select nome from rpc)
       and p.prosecdef and p.proconfig::text like '%search_path%')
  union all
  select 8, 'visitante não executa as funções; logado executa',
    (select count(*) = 6
       and bool_and(not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in (select nome from rpc))
  union all
  select 9, 'tabelas antigas continuam com RLS ligado',
    (select count(*) = 4 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname in ('profiles', 'tarefas', 'tarefas_ecossistema', 'equipes')
       and c.relrowsecurity)
  union all
  select 10, 'arquivamento: as colunas existem',
    (select count(*) = 2 from information_schema.columns
     where table_schema = 'public' and table_name = 'quadro_tarefas'
       and column_name in ('arquivada_em', 'arquivada_por'))
) t
order by ordem;
