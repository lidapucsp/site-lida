-- SEG-02: confere se as correções pegaram. SOMENTE LEITURA (um SELECT só).
-- Cada linha deve mostrar ok = true. As de ordem 1 a 4 valem desde a correção
-- urgente; as de 5 a 8 só depois da migration 20261205000001.
select * from (
  select 1 as ordem, 'urgente: regra que permitia virar admin foi removida' as item,
    not exists (select 1 from pg_policies where schemaname = 'public'
                and tablename = 'profiles' and policyname = 'Users can update own profile') as ok
  union all
  select 2, 'urgente: materiais com RLS ligado',
    (select relrowsecurity from pg_class where oid = 'public.materiais'::regclass)
  union all
  select 3, 'urgente: materiais com as duas regras',
    (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'materiais'
     and policyname in ('Membros podem ver materiais ativos', 'Admins podem gerenciar materiais'))
  union all
  select 4, 'todas as tabelas de public com RLS ligado',
    not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity)
  union all
  select 5, 'restante: 5 gatilhos de proteção ativos',
    (select count(*) = 5 from pg_trigger where tgname like 'guarda\_%' and tgenabled = 'O')
  union all
  select 6, 'restante: comunicados sem regra de alteração liberada',
    not exists (select 1 from pg_policies where schemaname = 'public'
                and tablename = 'comunicados_ecossistema' and cmd = 'UPDATE' and qual = 'true')
  union all
  select 7, 'restante: visitante não altera nem apaga materiais',
    not has_table_privilege('anon', 'public.materiais', 'UPDATE, DELETE, TRUNCATE')
  union all
  select 8, 'restante: formulário de contato continua liberado',
    has_table_privilege('anon', 'public.contatos', 'INSERT')
) t
order by ordem;
