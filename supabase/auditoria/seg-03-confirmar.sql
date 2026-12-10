-- SEG-03: confere a migration 20261206000000_seg03_visibilidade.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'processo oculto: regra pública exige exibir_site' as item,
    exists (select 1 from pg_policies where schemaname = 'public'
            and tablename = 'processos_seletivos' and cmd = 'SELECT'
            and qual like '%exibir_site%') as ok
  union all
  select 2, 'processo oculto: as 7 tabelas filhas seguem o processo',
    (select count(*) = 7 from pg_policies where schemaname = 'public' and cmd = 'SELECT'
     and qual like '%exibir_site%'
     and tablename in ('processo_seletivo_aprovados', 'processo_seletivo_compromissos', 'processo_seletivo_cronograma', 'processo_seletivo_faqs', 'processo_seletivo_infos', 'processo_seletivo_requisitos', 'processo_seletivo_resultados_anteriores'))
  union all
  select 3, 'processo seletivo: nenhuma leitura liberada para todos',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and (tablename = 'processos_seletivos' or tablename like 'processo\_seletivo\_%')
                and qual = 'true')
  union all
  select 4, 'admin vê inativos nas 5 tabelas',
    (select count(*) = 5 from pg_policies where schemaname = 'public' and cmd = 'SELECT'
     and policyname like 'Admins podem ver todos os registros de %')
) t
order by ordem;
