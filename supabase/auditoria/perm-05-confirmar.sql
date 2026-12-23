-- PERM-05: confere a migration 20261217000000_perm05_edicao_por_area.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
with esperado(tabela, area) as (
  values
    ('eventos', 'marketing'),
    ('publicacoes', 'marketing'),
    ('calendario', 'academico'),
    ('aulas', 'academico'),
    ('materiais', 'academico'),
    ('membros', 'administrativo'),
    ('processos_seletivos', 'administrativo'),
    ('processo_seletivo_infos', 'administrativo'),
    ('processo_seletivo_requisitos', 'administrativo'),
    ('processo_seletivo_compromissos', 'administrativo'),
    ('processo_seletivo_cronograma', 'administrativo'),
    ('processo_seletivo_faqs', 'administrativo'),
    ('processo_seletivo_resultados_anteriores', 'administrativo'),
    ('processo_seletivo_aprovados', 'administrativo')
),
pres(tabela) as (
  values ('comunicados'), ('contatos'), ('tarefas'), ('equipes'), ('funcoes_equipe'), ('membros_equipe'), ('metricas_membros'), ('tarefas_ecossistema'), ('entregas'), ('comunicados_ecossistema')
),
regras(prefixo, comando, funcao) as (
  values ('Área vê ', 'SELECT', 'edita_conteudo'), ('Área cria ', 'INSERT', 'edita_conteudo'),
         ('Área altera ', 'UPDATE', 'edita_conteudo'), ('Área apaga ', 'DELETE', 'apaga_conteudo')
)
select * from (
  select 1 as ordem, 'as 14 tabelas de conteúdo têm ver, criar, alterar e apagar, para a área certa' as item,
    (select count(*) = 56 from esperado e cross join regras r join pg_policies p
       on p.schemaname = 'public' and p.tablename = e.tabela and p.policyname = r.prefixo || e.tabela
      and p.cmd = r.comando and p.roles = '{authenticated}'
      and coalesce(p.qual, p.with_check) like '%' || r.funcao || '%' || e.area || '%'
      and (r.comando <> 'UPDATE' or p.with_check like '%edita_conteudo%' || e.area || '%')) as ok
  union all
  select 2, 'apagar: nenhuma regra de apagar do conteúdo usa a função de editar (colaborador não apaga)',
    not exists (select 1 from pg_policies p join esperado e on e.tabela = p.tablename
                where p.schemaname = 'public' and p.cmd = 'DELETE' and p.qual like '%edita_conteudo%')
    and not exists (select 1 from pg_policies p join esperado e on e.tabela = p.tablename
                    where p.schemaname = 'public' and p.cmd = 'ALL' and p.policyname like 'Área edita %')
  union all
  select 3, 'eixos: regra nova só para admin e presidência',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'eixos'
            and policyname = 'Admin e presidência editam eixos' and cmd = 'ALL'
            and qual like '%edita_conteudo_geral%' and with_check like '%edita_conteudo_geral%')
  union all
  select 4, 'presidente: regra em cada uma das 10 tabelas do painel, só para ela',
    (select count(*) = 10 from pres t join pg_policies p
       on p.schemaname = 'public' and p.tablename = t.tabela
      and p.policyname = 'Presidência gerencia ' || t.tabela and p.cmd = 'ALL'
      and p.roles = '{authenticated}' and p.qual like '%eu_presidente%' and p.with_check like '%eu_presidente%')
  union all
  select 5, 'profiles: a presidente só altera (nunca cria nem apaga) e as áreas não mexem',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles'
            and policyname = 'Presidência edita perfis' and cmd = 'UPDATE' and qual like '%eu_presidente%')
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles'
                    and (qual like '%edita_conteudo%' or with_check like '%edita_conteudo%'))
  union all
  select 6, 'nenhuma regra de área em comunicados nem contatos',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and tablename in ('comunicados', 'contatos')
                and (qual like '%edita_conteudo%' or with_check like '%edita_conteudo%'))
  union all
  select 7, 'as 4 funções existem, protegidas, com search_path fixo; visitante não executa, logado executa',
    (select count(*) = 4
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'lida_interno'
       and p.proname in ('edita_conteudo', 'apaga_conteudo', 'edita_conteudo_geral', 'eu_presidente'))
  union all
  select 8, 'nenhuma regra nova para visitante',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and (policyname like 'Área %' or policyname like 'Presidência %'
                     or policyname = 'Admin e presidência editam eixos')
                and not (roles = '{authenticated}'))
  union all
  select 9, 'gatilhos: a presidente passa pelas travas, mas só o admin mexe em is_admin',
    (select prosrc like '%eu_presidente%' and prosrc like '%Só o admin concede%'
     from pg_proc where proname = 'guarda_profiles' and pronamespace = 'public'::regnamespace)
    and (select prosrc like '%eu_presidente%'
         from pg_proc where proname = 'guarda_comunicados_ecossistema' and pronamespace = 'public'::regnamespace)
    and (select prosrc like '%eu_presidente%'
         from pg_proc where proname = 'guarda_tarefas_ecossistema' and pronamespace = 'public'::regnamespace)
) t
order by ordem;
