-- HIST-03/04: confere a migration 20261225000000_hist03_turmas.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true. Rode também ANTES de ligar o filtro (linha 12 a 14).
select * from (
  select 1 as ordem, 'as 4 tabelas novas existem com RLS ligado' as item,
    (select count(*) = 4 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity
       and c.relname in ('turmas', 'turma_membros', 'acessos_extras', 'acesso_config')) as ok
  union all
  select 2, 'aulas e materiais têm turma_id',
    (select count(*) = 2 from information_schema.columns where table_schema = 'public'
       and table_name in ('aulas', 'materiais') and column_name = 'turma_id')
  union all
  select 3, 'o interruptor existe (uma linha)',
    (select count(*) = 1 from public.acesso_config)
  union all
  select 4, 'visitante (anon) não tem acesso às 4 tabelas',
    (select not bool_or(has_table_privilege('anon', t, 'select')) from unnest(array['public.turmas', 'public.turma_membros', 'public.acessos_extras', 'public.acesso_config']) t)
  union all
  select 5, 'visitante não executa as funções de acesso',
    (select not bool_or(has_function_privilege('anon', f, 'execute'))
     from unnest(array['lida_interno.ve_conteudo(uuid,text,uuid)', 'lida_interno.ve_perfil(uuid)', 'lida_interno.concede_acesso()',
                       'lida_interno.gerencia_turmas()', 'public.sugerir_vinculos(uuid)', 'public.classificar_conteudo(text,uuid,date,date)']) f)
  union all
  select 6, 'acessos extras: não há regra de apagar (revogar só marca)',
    (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename = 'acessos_extras' and cmd in ('DELETE', 'ALL'))
  union all
  select 7, 'as 3 regras novas de leitura existem',
    (select count(*) = 3 from pg_policies where schemaname = 'public' and cmd = 'SELECT'
       and policyname in ('Membro vê aulas da turma', 'Membro vê materiais da turma', 'Perfis: própria turma ou cargo'))
  union all
  select 8, 'as regras de edição por área (PERM-05) de aulas e materiais continuam (4 cada)',
    (select count(*) = 8 from pg_policies where schemaname = 'public' and tablename in ('aulas', 'materiais') and policyname like 'Área %')
  union all
  select 9, 'as turmas 2026.1 e 2026.2 existem',
    (select count(*) = 2 from public.turmas where codigo in ('2026.1', '2026.2'))
  union all
  select 10, 'nenhum vínculo ou acesso extra aponta para aprovado de outro processo',
    (select count(*) = 0 from public.turma_membros m join public.turmas t on t.id = m.turma_id
       join public.processo_seletivo_aprovados a on a.id = m.aprovado_id
     where a.processo_id is distinct from t.processo_id)
  union all
  select 11, 'o gatilho de carimbo está nas 4 tabelas',
    (select count(distinct tgrelid) = 4 from pg_trigger where not tgisinternal
       and tgname in ('turma_membros_carimbo', 'acessos_extras_carimbo', 'turmas_carimbo', 'acesso_config_carimbo'))
  union all
  -- 12 a 14: antes de LIGAR o filtro
  select 12, 'sem regra antiga aberta em aulas e materiais (senão o filtro não vale)',
    (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename in ('aulas', 'materiais') and cmd = 'SELECT'
       and (lida_interno.politica_aberta(qual) or qual is null))
  union all
  select 13, 'sem regra antiga aberta em profiles (senão o filtro não vale)',
    (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename = 'profiles' and cmd = 'SELECT'
       and (lida_interno.politica_aberta(qual) or qual is null))
  union all
  select 14, 'contas sem cargo e sem turma (deve ser 0 antes de ligar; veja quem são com a consulta no fim)',
    (select count(*) = 0 from public.profiles p
     where not coalesce(p.is_admin, false)
       and not exists (select 1 from public.pessoas_cargos c where c.pessoa_id = p.id)
       and not exists (select 1 from public.turma_membros m where m.pessoa_id = p.id and m.situacao = 'ativo'))
) t
order by ordem;

-- CONFERÊNCIA MANUAL antes de ligar o filtro: as regras de leitura que restam nessas tabelas. Só devem aparecer regras que dependem de
-- cargo, admin, turma (lida_interno.*) ou da área. Qualquer outra (sem função, ou 'true') deixa o filtro sem efeito.
-- select tablename, policyname, roles, qual from pg_policies
-- where schemaname = 'public' and tablename in ('aulas', 'materiais', 'profiles') and cmd in ('SELECT', 'ALL') order by 1, 2;

-- Quem falta ligar (ids, sem nome): rode quando a linha 14 der false
-- select p.id from public.profiles p
-- where not coalesce(p.is_admin, false)
--   and not exists (select 1 from public.pessoas_cargos c where c.pessoa_id = p.id)
--   and not exists (select 1 from public.turma_membros m where m.pessoa_id = p.id and m.situacao = 'ativo');
