-- MAIL-03: confere a migration 20261227000000_mail03_modelos.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true. (A linha 8 só vale no Supabase real, onde existe o Storage;
-- sem Storage ela mostra true por não haver o que conferir.)
select * from (
  select 1 as ordem, 'a tabela modelos_email_predefinicoes existe com RLS ligada' as item,
    (select coalesce(bool_and(c.relrowsecurity), false) and count(*) = 1
     from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = 'modelos_email_predefinicoes') as ok
  union all
  select 2, 'visitante (anon) não tem nenhum acesso à tabela',
    not exists (select 1 from information_schema.role_table_grants
                where table_schema = 'public' and table_name = 'modelos_email_predefinicoes' and grantee in ('anon', 'PUBLIC'))
  union all
  select 3, 'existem 4 regras (ler, criar, alterar, apagar), todas só para logados',
    (select count(*) = 4 and bool_and(roles = '{authenticated}') and count(distinct cmd) = 4
     from pg_policies where schemaname = 'public' and tablename = 'modelos_email_predefinicoes')
  union all
  select 4, 'todas as regras usam a permissão de enviar comunicados (envios_email_le)',
    (select bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%envios_email_le%')
     from pg_policies where schemaname = 'public' and tablename = 'modelos_email_predefinicoes')
  union all
  select 5, 'as colunas esperadas existem',
    (select count(*) = 9 from information_schema.columns
     where table_schema = 'public' and table_name = 'modelos_email_predefinicoes')
  union all
  select 6, 'não há coluna para destinatários',
    not exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'modelos_email_predefinicoes'
                  and column_name in ('destinatarios', 'emails', 'lista'))
  union all
  select 7, 'o gatilho que protege criado_por e criado_em existe',
    exists (select 1 from pg_trigger where tgname = 'modelos_email_predef_guarda' and not tgisinternal)
  union all
  select 8, 'bucket email-imagens: público, 2 MB, só PNG e JPG',
    case when to_regclass('storage.buckets') is null then true else
      (select count(*) = 1 and bool_and(public and file_size_limit = 2097152
         and allowed_mime_types @> array['image/png', 'image/jpeg'] and cardinality(allowed_mime_types) = 2)
       from storage.buckets where id = 'email-imagens') end
  union all
  select 9, 'bucket: 4 regras, só para logados, todas com a permissão de enviar comunicados',
    case when to_regclass('storage.objects') is null then true else
      (select count(*) = 4 and bool_and(roles = '{authenticated}')
         and bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%envios_email_le%')
       from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'Imagens de e-mail:%') end
) t
order by ordem;
