-- Reversão da migration 20261224000002_mail02_envio.sql
-- ATENÇÃO: apaga a tabela envios_email e todo o histórico de envios em lotes (o histórico antigo, na tabela
-- comunicados, não é tocado). Antes de rodar, desfaça a publicação da função send-email nova
-- (ela grava nessa tabela). Rode à mão no SQL Editor.
begin;

drop policy if exists "Envios de e-mail: admin e presidente leem" on public.envios_email;
drop table if exists public.envios_email;
drop function if exists lida_interno.envios_email_le();

commit;
