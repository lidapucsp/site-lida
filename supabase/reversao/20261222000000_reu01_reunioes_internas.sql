-- Reversão da migration 20261222000000_reu01_reunioes_internas.sql
-- ATENÇÃO: apaga a tabela reunioes_internas e todas as atas guardadas nela. Faça backup antes se já houver dados.
-- Não toca em nenhuma outra tabela nem regra. Rode à mão no SQL Editor.
begin;

drop table if exists public.reunioes_internas;
drop function if exists lida_interno.reunioes_carimba();
drop function if exists lida_interno.reunioes_ve();
drop function if exists lida_interno.reunioes_edita();
drop function if exists lida_interno.reunioes_apaga();
drop function if exists lida_interno.eh_diretor_de_alguma_area(uuid);

commit;
