-- HIST-02: tela de histórico por semestre (/membros/historico).
-- Só ACRESCENTA duas funções de leitura; nenhuma tabela, regra ou dado muda. Depende da HIST-03 (20261225000000).
-- Reversão: supabase/reversao/20261227000002_hist02_historico.sql
-- Confirmação: supabase/auditoria/hist-02-confirmar.sql
-- Idempotente: pode rodar de novo.
--
-- Por que existe: a regra de turma_membros deixa o membro ler só o próprio vínculo. Para a tela listar "quem é da minha turma"
-- (e contar) sem abrir a tabela, estas funções repetem a regra de visibilidade da HIST-03 (ve_conteudo / ve_perfil):
--   * pasta (turma) visível  = lida_interno.ve_conteudo(turma, 'turma', null): filtro desligado, admin, qualquer cargo,
--     vínculo ativo na turma ou acesso extra vigente à turma inteira;
--   * pessoas da turma visíveis = quem é da turma (vínculo ativo), quem tem cargo ou admin; quem só tem acesso extra à turma
--     vê as aulas e os materiais, mas NÃO os nomes (nem a contagem), como já é nos perfis;
--   * diretoria (quem tem cargo) é visível a todo logado, como já é nos perfis (ve_perfil).
-- Aulas e materiais NÃO passam por aqui: a tela os lê direto e a RLS decide, e as contagens saem do que chegou.
begin;

do $$
begin
  if to_regclass('public.turma_membros') is null or to_regclass('public.turmas') is null
     or to_regprocedure('lida_interno.ve_conteudo(uuid,text,uuid)') is null
     or to_regprocedure('lida_interno.filtro_ligado()') is null
     or to_regprocedure('lida_interno.tem_algum_cargo(uuid)') is null then
    raise exception 'Aplique antes a HIST-03 (20261225000000_hist03_turmas.sql)';
  end if;
end $$;

-- Pastas que a pessoa logada pode abrir, e se ela pode ver as pessoas de cada uma.
create or replace function public.historico_turmas()
returns table (turma_id uuid, ve_pessoas boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id,
         (not lida_interno.filtro_ligado()
          or coalesce(public.is_admin(auth.uid()), false)
          or lida_interno.tem_algum_cargo(auth.uid())
          or exists (select 1 from public.turma_membros m
                     where m.pessoa_id = auth.uid() and m.turma_id = t.id and m.situacao = 'ativo'))
  from public.turmas t
  where auth.uid() is not null
    and lida_interno.ve_conteudo(t.id, 'turma', null)
$$;

-- Pessoas das pastas visíveis: 'membro' (vínculo ativo, sem cargo; um por turma) e 'diretoria' (quem tem cargo; turma nula).
-- Só devolve ids; os nomes vêm de profiles, que continua sob a regra de perfis.
create or replace function public.historico_pessoas()
returns table (turma_id uuid, pessoa_id uuid, papel text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.turma_id, m.pessoa_id, 'membro'::text
  from public.historico_turmas() h
  join public.turma_membros m on m.turma_id = h.turma_id and m.situacao = 'ativo'
  where h.ve_pessoas
    and not lida_interno.tem_algum_cargo(m.pessoa_id)
  union all
  select null::uuid, c.pessoa_id, 'diretoria'::text
  from (select distinct pessoa_id from public.pessoas_cargos) c
  join public.profiles p on p.id = c.pessoa_id
  where auth.uid() is not null
$$;

revoke all on function public.historico_turmas(), public.historico_pessoas() from public, anon;
grant execute on function public.historico_turmas(), public.historico_pessoas() to authenticated;

commit;

notify pgrst, 'reload schema';
