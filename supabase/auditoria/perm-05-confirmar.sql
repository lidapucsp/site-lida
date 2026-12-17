-- PERM-05: confere a migration 20261217000000_perm05_edicao_por_area.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
with esperado(tabela, politica, area) as (
  values
    ('eventos', 'Área edita eventos', 'marketing'),
    ('publicacoes', 'Área edita publicacoes', 'marketing'),
    ('calendario', 'Área edita calendario', 'academico'),
    ('aulas', 'Área edita aulas', 'academico'),
    ('materiais', 'Área edita materiais', 'academico'),
    ('membros', 'Área edita membros', 'administrativo'),
    ('processos_seletivos', 'Área edita processos seletivos', 'administrativo'),
    ('processo_seletivo_infos', 'Área edita processo_seletivo_infos', 'administrativo'),
    ('processo_seletivo_requisitos', 'Área edita processo_seletivo_requisitos', 'administrativo'),
    ('processo_seletivo_compromissos', 'Área edita processo_seletivo_compromissos', 'administrativo'),
    ('processo_seletivo_cronograma', 'Área edita processo_seletivo_cronograma', 'administrativo'),
    ('processo_seletivo_faqs', 'Área edita processo_seletivo_faqs', 'administrativo'),
    ('processo_seletivo_resultados_anteriores', 'Área edita processo_seletivo_resultados_anteriores', 'administrativo'),
    ('processo_seletivo_aprovados', 'Área edita processo_seletivo_aprovados', 'administrativo')
)
select * from (
  select 1 as ordem, 'as 14 tabelas de conteúdo têm a regra da sua área, para a área certa' as item,
    (select count(*) = 14 from esperado e join pg_policies p
       on p.schemaname = 'public' and p.tablename = e.tabela and p.policyname = e.politica
      and p.cmd = 'ALL' and p.roles = '{authenticated}'
      and p.qual like '%edita_conteudo%' || e.area || '%'
      and p.with_check like '%edita_conteudo%' || e.area || '%') as ok
  union all
  select 2, 'eixos: regra nova só para admin e presidência',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'eixos'
            and policyname = 'Admin e presidência editam eixos' and cmd = 'ALL'
            and qual like '%edita_conteudo_geral%' and with_check like '%edita_conteudo_geral%')
  union all
  select 3, 'nenhuma regra nova em comunicados, contatos nem profiles',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and tablename in ('comunicados', 'contatos', 'profiles')
                and (qual like '%edita_conteudo%' or with_check like '%edita_conteudo%'))
  union all
  select 4, 'as funções existem, protegidas, com search_path fixo; visitante não executa, logado executa',
    (select count(*) = 2
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and not has_function_privilege('anon', p.oid, 'execute')
                    and has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'lida_interno' and p.proname in ('edita_conteudo', 'edita_conteudo_geral'))
  union all
  select 5, 'a regra de escrita só vale para o papel authenticated (visitante fora)',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and policyname like 'Área edita %' and not (roles = '{authenticated}'))
) t
order by ordem;
