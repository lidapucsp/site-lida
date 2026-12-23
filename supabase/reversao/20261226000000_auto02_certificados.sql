-- Reversão da migration 20261226000000_auto02_certificados.sql
-- ATENÇÃO: apaga o registro de certificados emitidos e o cadastro de assinaturas e fundos.
-- Faça antes um backup, por exemplo: select * from public.certificados;
-- Os ARQUIVOS do bucket "certificados" não são apagados por SQL no Supabase real (o Storage protege):
-- depois de rodar isto, esvazie e remova o bucket em Storage, no painel.
-- Rode à mão no SQL Editor. Nenhuma tabela antiga é alterada.
begin;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Certificados arquivos: ler" on storage.objects';
    execute 'drop policy if exists "Certificados arquivos: enviar" on storage.objects';
    execute 'drop policy if exists "Certificados arquivos: alterar" on storage.objects';
    execute 'drop policy if exists "Certificados arquivos: apagar" on storage.objects';
    begin
      delete from storage.buckets where id = 'certificados';
    exception when others then
      raise notice 'Bucket certificados não removido (tem arquivos?). Esvazie e remova em Storage, no painel.';
    end;
  end if;
end $$;

drop function if exists public.emitir_certificados(uuid, uuid[], numeric, text, uuid[], boolean);
drop function if exists public.emitir_certificados(uuid, uuid[], numeric, text, uuid[]);
drop function if exists public.verificar_certificado(text);
drop table if exists public.certificados;
drop table if exists public.certificado_assinaturas;
drop table if exists public.certificado_fundos;
drop function if exists lida_interno.pode_gerir_certificados();

commit;

notify pgrst, 'reload schema';
