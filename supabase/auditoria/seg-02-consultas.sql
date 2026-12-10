-- SEG-02: levantamento do estado real das regras de acesso (RLS)
-- Projeto: uyzajikvwtejsnljzbuq
--
-- SOMENTE LEITURA: é um único SELECT. Não cria, altera nem apaga nada.
-- Não lê o conteúdo das tabelas do site; de dados, só conta linhas (totais).
-- E-mails e chaves que porventura estejam escritos dentro de regras,
-- funções ou triggers são mascarados no resultado.
--
-- Como usar: cole tudo no SQL Editor, clique em Run e exporte o resultado
-- (uma linha, uma coluna chamada "relatorio").

with
tabelas as (
  select jsonb_agg(jsonb_build_object(
    'schema', n.nspname,
    'nome', c.relname,
    'tipo', c.relkind::text,               -- r=tabela, v=view, m=view materializada
    'rls', c.relrowsecurity,
    'rls_forcado', c.relforcerowsecurity,
    'dono', pg_get_userbyid(c.relowner),
    'opcoes', c.reloptions,                -- views: security_invoker
    'definicao_view', case when c.relkind in ('v','m') then pg_get_viewdef(c.oid, true) end,
    'anon', concat_ws(',',
      case when has_table_privilege('anon', c.oid, 'SELECT') then 'select' end,
      case when has_table_privilege('anon', c.oid, 'INSERT') then 'insert' end,
      case when has_table_privilege('anon', c.oid, 'UPDATE') then 'update' end,
      case when has_table_privilege('anon', c.oid, 'DELETE') then 'delete' end,
      case when has_table_privilege('anon', c.oid, 'TRUNCATE') then 'truncate' end),
    'authenticated', concat_ws(',',
      case when has_table_privilege('authenticated', c.oid, 'SELECT') then 'select' end,
      case when has_table_privilege('authenticated', c.oid, 'INSERT') then 'insert' end,
      case when has_table_privilege('authenticated', c.oid, 'UPDATE') then 'update' end,
      case when has_table_privilege('authenticated', c.oid, 'DELETE') then 'delete' end,
      case when has_table_privilege('authenticated', c.oid, 'TRUNCATE') then 'truncate' end)
  ) order by n.nspname, c.relname) as j
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r','p','v','m','f')
    and (n.nspname = 'public'
         or (n.nspname = 'storage' and c.relname in ('objects','buckets')))
),
colunas as (
  select jsonb_agg(jsonb_build_object(
    'tabela', c.relname,
    'coluna', a.attname,
    'tipo', format_type(a.atttypid, a.atttypmod),
    'obrigatoria', a.attnotnull,
    'padrao', pg_get_expr(d.adbin, d.adrelid),
    'grants_na_coluna', a.attacl::text
  ) order by c.relname, a.attnum) as j
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname = 'public' and c.relkind in ('r','p','v','m','f')
    and a.attnum > 0 and not a.attisdropped
),
restricoes as (
  select jsonb_agg(jsonb_build_object(
    'tabela', c.relname,
    'nome', k.conname,
    'definicao', pg_get_constraintdef(k.oid)
  ) order by c.relname, k.conname) as j
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
),
politicas as (
  select jsonb_agg(to_jsonb(p) order by p.schemaname, p.tablename, p.policyname) as j
  from pg_policies p
),
funcoes as (
  select jsonb_agg(jsonb_build_object(
    'schema', n.nspname,
    'nome', p.proname,
    'argumentos', pg_get_function_identity_arguments(p.oid),
    'security_definer', p.prosecdef,
    'config', p.proconfig,                 -- search_path
    'dono', pg_get_userbyid(p.proowner),
    'anon_executa', has_function_privilege('anon', p.oid, 'EXECUTE'),
    'authenticated_executa', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
    'definicao', pg_get_functiondef(p.oid)
  ) order by n.nspname, p.proname) as j
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where p.prokind in ('f','p')
    and not exists (select 1 from pg_depend dep
                    where dep.classid = 'pg_proc'::regclass
                      and dep.objid = p.oid and dep.deptype = 'e')
    and (n.nspname = 'public'
         or (p.prosecdef and n.nspname not in (
              'pg_catalog','information_schema','auth','storage','realtime','extensions',
              'graphql','graphql_public','vault','pgsodium','pgbouncer',
              'supabase_functions','supabase_migrations','net','cron')))
),
gatilhos as (
  select jsonb_agg(jsonb_build_object(
    'schema', n.nspname,
    'tabela', c.relname,
    'nome', t.tgname,
    'ativo', t.tgenabled::text,
    'funcao', fn.nspname || '.' || p.proname,
    -- webhooks do banco guardam cabeçalhos com chave: os argumentos são ocultados
    'definicao', regexp_replace(pg_get_triggerdef(t.oid),
                   'http_request\s*\(.*\)', 'http_request([ARGUMENTOS OCULTOS])')
  ) order by n.nspname, c.relname, t.tgname) as j
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid
  join pg_namespace fn on fn.oid = p.pronamespace
  where not t.tgisinternal
    and n.nspname in ('public','auth','storage')
),
buckets as (
  select jsonb_agg(jsonb_build_object(
    'id', b.id,
    'publico', b.public,
    'limite_bytes', b.file_size_limit,
    'tipos_permitidos', b.allowed_mime_types,
    'total_arquivos', (select count(*) from storage.objects o where o.bucket_id = b.id)
  ) order by b.id) as j
  from storage.buckets b
),
tempo_real as (
  select jsonb_agg(jsonb_build_object(
    'publicacao', pubname, 'schema', schemaname, 'tabela', tablename
  ) order by pubname, tablename) as j
  from pg_publication_tables
),
totais as (
  select jsonb_build_object(
    'usuarios_auth', (select count(*) from auth.users),
    'usuarios_sem_email_confirmado', (select count(*) from auth.users where email_confirmed_at is null),
    'usuarios_sem_perfil', (select count(*) from auth.users u
                            where not exists (select 1 from public.profiles p where p.id = u.id)),
    'perfis', (select count(*) from public.profiles),
    'admins', (select count(*) from public.profiles where is_admin)
  ) as j
)
select
  regexp_replace(
  regexp_replace(
  regexp_replace(
    jsonb_pretty(jsonb_build_object(
      'tabelas',    (select j from tabelas),
      'colunas',    (select j from colunas),
      'restricoes', (select j from restricoes),
      'politicas',  (select j from politicas),
      'funcoes',    (select j from funcoes),
      'gatilhos',   (select j from gatilhos),
      'buckets',    (select j from buckets),
      'tempo_real', (select j from tempo_real),
      'totais',     (select j from totais)
    )),
    'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+', '[CHAVE REMOVIDA]', 'g'),
    'sb_(secret|publishable)_[A-Za-z0-9_-]+', '[CHAVE REMOVIDA]', 'g'),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[EMAIL REMOVIDO]', 'g')
  as relatorio;
