-- Reversão da migration 20261227000000_mail03_modelos.sql
-- ATENÇÃO: apaga as predefinições salvas (tabela modelos_email_predefinicoes) e as regras do bucket "email-imagens".
-- Os ARQUIVOS do bucket (fotos) não são apagados por SQL: remova-os no painel (Storage > email-imagens) e
-- depois apague o bucket. E-mails já enviados com foto continuam mostrando a foto enquanto o arquivo existir.
-- Rode à mão no SQL Editor.
begin;

drop policy if exists "Predefinições de e-mail: ler" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: criar" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: alterar" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: apagar" on public.modelos_email_predefinicoes;
drop trigger if exists modelos_email_predef_guarda on public.modelos_email_predefinicoes;
drop table if exists public.modelos_email_predefinicoes;
drop function if exists lida_interno.modelos_email_guarda();

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "Imagens de e-mail: listar" on storage.objects';
    execute 'drop policy if exists "Imagens de e-mail: enviar" on storage.objects';
    execute 'drop policy if exists "Imagens de e-mail: alterar" on storage.objects';
    execute 'drop policy if exists "Imagens de e-mail: apagar" on storage.objects';
    -- o bucket só é removido se estiver vazio (o Supabase não deixa apagar bucket com arquivos)
    if not exists (select 1 from storage.objects where bucket_id = 'email-imagens') then
      delete from storage.buckets where id = 'email-imagens';
    end if;
  end if;
end $$;

commit;
