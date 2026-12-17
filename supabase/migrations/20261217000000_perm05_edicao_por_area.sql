-- PERM-05: edição do conteúdo do site por área + poderes da presidente no painel. Idempotente.
-- Só ACRESCENTA regras (e endurece três gatilhos para a presidente): as de admin (profiles.is_admin)
-- e as de leitura pública, itens ocultos e soft delete (SEG-02/SEG-03) continuam como estão.
-- Depende de 20261210000002_perm02_areas_cargos.sql.
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261217000000_perm05_edicao_por_area.sql
--
-- 1) Conteúdo por área (diretor e colaborador criam, editam e desativam; só diretor APAGA):
--      marketing       eventos, publicacoes
--      academico       calendario, aulas (reuniões), materiais
--      administrativo  membros (equipe da página Sobre), processos_seletivos e as 7 processo_seletivo_*
--    Admin e presidente (cargos): as três áreas, apagando também, e os eixos.
-- 2) Presidente (cargo): quase tudo que o admin atual faz no painel. Única trava: não concede
--    nem tira is_admin, nem o cargo de admin (a regra dos cargos, da PERM-02, já impede o segundo).
--    Cobre: comunicados, contatos, tarefas (antigas), equipes, funcoes_equipe, membros_equipe,
--    metricas_membros, tarefas_ecossistema, entregas, comunicados_ecossistema e a edição de perfis.
--    Fora (o painel de hoje não usa ou está desligado): fórum, chat, interesses.
begin;

-- Pré-condições: se alguma falhar, nada é alterado.
do $$
declare t text;
begin
  if to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null
     or to_regprocedure('lida_interno.dirige(uuid,text)') is null
     or to_regprocedure('lida_interno.da_area(uuid,text)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
  foreach t in array array['eixos', 'profiles', 'eventos', 'publicacoes', 'calendario', 'aulas', 'materiais', 'membros', 'processos_seletivos', 'processo_seletivo_infos', 'processo_seletivo_requisitos', 'processo_seletivo_compromissos', 'processo_seletivo_cronograma', 'processo_seletivo_faqs', 'processo_seletivo_resultados_anteriores', 'processo_seletivo_aprovados', 'comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe', 'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Tabela public.% não encontrada', t;
    end if;
  end loop;
  foreach t in array array['guarda_profiles', 'guarda_comunicados_ecossistema', 'guarda_tarefas_ecossistema'] loop
    if to_regprocedure('public.' || t || '()') is null then
      raise exception 'Função public.%() não encontrada: aplique antes a SEG-02', t;
    end if;
  end loop;
end $$;

-- ============================================================
-- 1) Funções (todas respondem só sobre quem está chamando, auth.uid():
--    não servem para espiar o cargo dos outros)
-- ============================================================

-- edita (cria, altera, desativa) o conteúdo da área: admin, presidente, diretor ou colaborador dela
create or replace function lida_interno.edita_conteudo(p_area text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and p_area is not null
     and (lida_interno.eh_gestor_geral(auth.uid())
          or lida_interno.da_area(auth.uid(), p_area))
$$;

-- APAGA de vez o conteúdo da área: admin, presidente ou DIRETOR dela. Colaborador não.
create or replace function lida_interno.apaga_conteudo(p_area text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and p_area is not null
     and (lida_interno.eh_gestor_geral(auth.uid())
          or lida_interno.dirige(auth.uid(), p_area))
$$;

-- admin e presidente (para o que não é de nenhuma área, como os eixos)
create or replace function lida_interno.edita_conteudo_geral()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and lida_interno.eh_gestor_geral(auth.uid())
$$;

-- a pessoa logada tem o cargo de presidente
create or replace function lida_interno.eu_presidente()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and lida_interno.tem_cargo(auth.uid(), 'presidente')
$$;

revoke all on function lida_interno.edita_conteudo(text), lida_interno.apaga_conteudo(text),
  lida_interno.edita_conteudo_geral(), lida_interno.eu_presidente() from public, anon;
grant execute on function lida_interno.edita_conteudo(text), lida_interno.apaga_conteudo(text),
  lida_interno.edita_conteudo_geral(), lida_interno.eu_presidente() to authenticated;

-- ============================================================
-- 2) Conteúdo por área: ver, criar e alterar (diretor e colaborador); apagar (só diretor)
-- Quem edita também vê os itens ocultos, senão o banco recusa desativar um item.
-- As regras atuais (admin, leitura pública) seguem valendo.
-- ============================================================

-- a versão anterior chamou esta regra com espaços (e não com underscore): ela deixava o colaborador apagar
drop policy if exists "Área edita processos seletivos" on public.processos_seletivos;

do $$
declare r record;
begin
  for r in select * from (values
    ('eventos', 'marketing'),
    ('publicacoes', 'marketing'),
    ('calendario', 'academico'),
    ('aulas', 'academico'),
    ('materiais', 'academico'),
    ('membros', 'administrativo'),
    ('processos_seletivos', 'administrativo'),
    ('processo_seletivo_infos', 'administrativo'),
    ('processo_seletivo_requisitos', 'administrativo'),
    ('processo_seletivo_compromissos', 'administrativo'),
    ('processo_seletivo_cronograma', 'administrativo'),
    ('processo_seletivo_faqs', 'administrativo'),
    ('processo_seletivo_resultados_anteriores', 'administrativo'),
    ('processo_seletivo_aprovados', 'administrativo')
  ) v(tabela, area) loop
    -- versão anterior desta migration (uma regra "for all" que deixava o colaborador apagar)
    execute format('drop policy if exists %I on public.%I', 'Área edita ' || r.tabela, r.tabela);

    execute format('drop policy if exists %I on public.%I', 'Área vê ' || r.tabela, r.tabela);
    execute format('create policy %I on public.%I for select to authenticated using (lida_interno.edita_conteudo(%L))',
      'Área vê ' || r.tabela, r.tabela, r.area);

    execute format('drop policy if exists %I on public.%I', 'Área cria ' || r.tabela, r.tabela);
    execute format('create policy %I on public.%I for insert to authenticated with check (lida_interno.edita_conteudo(%L))',
      'Área cria ' || r.tabela, r.tabela, r.area);

    execute format('drop policy if exists %I on public.%I', 'Área altera ' || r.tabela, r.tabela);
    execute format('create policy %I on public.%I for update to authenticated using (lida_interno.edita_conteudo(%L)) with check (lida_interno.edita_conteudo(%L))',
      'Área altera ' || r.tabela, r.tabela, r.area, r.area);

    execute format('drop policy if exists %I on public.%I', 'Área apaga ' || r.tabela, r.tabela);
    execute format('create policy %I on public.%I for delete to authenticated using (lida_interno.apaga_conteudo(%L))',
      'Área apaga ' || r.tabela, r.tabela, r.area);
  end loop;
end $$;

-- Eixos: só admin e presidente (cargos). Nenhuma área edita.
drop policy if exists "Admin e presidência editam eixos" on public.eixos;
create policy "Admin e presidência editam eixos" on public.eixos
  for all to authenticated
  using (lida_interno.edita_conteudo_geral())
  with check (lida_interno.edita_conteudo_geral());

-- ============================================================
-- 3) Presidente: o mesmo que o admin atual nas tabelas do painel
-- ============================================================

do $$
declare t text;
begin
  foreach t in array array['comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe', 'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    execute format('drop policy if exists %I on public.%I', 'Presidência gerencia ' || t, t);
    execute format('create policy %I on public.%I for all to authenticated using (lida_interno.eu_presidente()) with check (lida_interno.eu_presidente())',
      'Presidência gerencia ' || t, t);
  end loop;
end $$;

-- Perfis: a presidente edita os dados dos participantes (nome, vínculo, cargo antigo...).
-- Só alterar: criar e remover contas passa pela função manage-users. is_admin: ver o gatilho abaixo.
drop policy if exists "Presidência edita perfis" on public.profiles;
create policy "Presidência edita perfis" on public.profiles
  for update to authenticated
  using (lida_interno.eu_presidente())
  with check (lida_interno.eu_presidente());

-- ============================================================
-- 4) Gatilhos: a presidente passa pelas travas de quem é admin, MENOS a de is_admin
-- ============================================================

-- profiles: a presidente muda tudo, exceto id, created_at e is_admin (nem o dela, nem o dos outros)
create or replace function public.guarda_profiles()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    if lida_interno.eu_presidente() then
      if (new.id, new.is_admin, new.created_at)
         is distinct from
         (old.id, old.is_admin, old.created_at) then
        raise exception 'Só o admin concede ou retira o acesso de admin' using errcode = '42501';
      end if;
    elsif (new.id, new.is_admin, new.membro_id, new.cargo, new.username, new.created_at)
       is distinct from
       (old.id, old.is_admin, old.membro_id, old.cargo, old.username, old.created_at) then
      raise exception 'Sem permissão para alterar este campo do perfil' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function public.guarda_comunicados_ecossistema()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) and not lida_interno.eu_presidente() then
    if (to_jsonb(new) - 'lido_por') is distinct from (to_jsonb(old) - 'lido_por')
       -- ninguém que já estava na lista pode sair
       or not (coalesce(new.lido_por, '{}') @> coalesce(old.lido_por, '{}'))
       -- só pode acrescentar a si mesmo
       or not (array_remove(coalesce(new.lido_por, '{}'), auth.uid())
               <@ coalesce(old.lido_por, '{}')) then
      raise exception 'Só é possível marcar o comunicado como lido' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function public.guarda_tarefas_ecossistema()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) and not lida_interno.eu_presidente() then
    if (to_jsonb(new) - array['status', 'concluida_em', 'updated_at'])
       is distinct from
       (to_jsonb(old) - array['status', 'concluida_em', 'updated_at']) then
      raise exception 'Só é possível alterar o status da tarefa' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

commit;

notify pgrst, 'reload schema';
