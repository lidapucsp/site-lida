-- AUTO-02: confere a migration 20261226000000_auto02_certificados.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'as 3 tabelas existem com RLS ligada' as item,
    (select count(*) = 3 and bool_and(c.relrowsecurity)
     from pg_class c where c.relnamespace = 'public'::regnamespace
       and c.relname in ('certificados', 'certificado_assinaturas', 'certificado_fundos')) as ok
  union all
  select 2, 'visitante (anon) não tem nenhum acesso às tabelas',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name in ('certificados', 'certificado_assinaturas', 'certificado_fundos')
                  and grantee in ('anon', 'PUBLIC'))
  union all
  select 3, 'certificados: logado só lê (emitir é só pela função emitir_certificados)',
    exists (select 1 from information_schema.role_table_grants where table_name = 'certificados'
            and grantee = 'authenticated' and privilege_type = 'SELECT')
    and not exists (select 1 from information_schema.role_table_grants where table_name = 'certificados'
                    and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'))
    and not exists (select 1 from information_schema.column_privileges where table_name = 'certificados'
                    and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE'))
  union all
  select 4, 'as 9 regras das tabelas existem, só para logados; ver usa pode_marcar_presenca, escrever usa pode_gerir_certificados',
    (select count(*) = 9 and bool_and(roles = '{authenticated}'
        and case when cmd = 'SELECT' then qual like '%pode_marcar_presenca%'
                 else coalesce(qual, with_check) like '%pode_gerir_certificados%' end)
     from pg_policies where schemaname = 'public' and tablename in ('certificados', 'certificado_assinaturas', 'certificado_fundos'))
  union all
  select 5, 'funções protegidas (search_path fixo): visitante só executa verificar_certificado',
    (select count(*) = 3
       and bool_and(p.prosecdef and p.proconfig::text like '%search_path%'
                    and has_function_privilege('authenticated', p.oid, 'execute')
                    and (has_function_privilege('anon', p.oid, 'execute') = (p.proname = 'verificar_certificado')))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'lida_interno' and p.proname = 'pode_gerir_certificados')
        or (n.nspname = 'public' and p.proname in ('emitir_certificados', 'verificar_certificado')))
  union all
  select 6, 'código do certificado: 8 caracteres e único (constraint no banco)',
    exists (select 1 from pg_constraint where conrelid = 'public.certificados'::regclass and contype = 'u'
            and pg_get_constraintdef(oid) like '%(codigo)%')
    and exists (select 1 from pg_constraint where conrelid = 'public.certificados'::regclass and contype = 'c'
                and pg_get_constraintdef(oid) like '%{8}%')
  union all
  select 7, 'assinaturas e fundos: logado não troca o caminho do arquivo depois de criado',
    not exists (select 1 from information_schema.column_privileges
                where table_name in ('certificado_assinaturas', 'certificado_fundos') and grantee = 'authenticated'
                  and privilege_type = 'UPDATE' and column_name in ('arquivo', 'id', 'criado_por'))
  union all
  -- só no Supabase real (com Storage): bucket existe, é privado e tem as 4 regras de arquivos
  select 8, 'bucket certificados existe, é privado, só png/jpeg até 2 MB, com as 4 regras de arquivos',
    case when to_regclass('storage.buckets') is null then true
      else (select count(*) = 1 and bool_and(not public and file_size_limit = 2097152
                     and allowed_mime_types @> array['image/png', 'image/jpeg'])
            from storage.buckets where id = 'certificados')
        and (select count(*) = 4 from pg_policies where schemaname = 'storage' and tablename = 'objects'
               and policyname like 'Certificados arquivos:%')
    end
) t order by ordem;
