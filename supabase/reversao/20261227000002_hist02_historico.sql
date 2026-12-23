-- Reversão da migration 20261227000002_hist02_historico.sql
-- Só remove as duas funções de leitura da tela de histórico. Nenhuma tabela nem dado muda.
-- Sem as funções, a tela /membros/historico mostra um aviso e o resto do site segue igual.
begin;

drop function if exists public.historico_pessoas();
drop function if exists public.historico_turmas();

commit;

notify pgrst, 'reload schema';
