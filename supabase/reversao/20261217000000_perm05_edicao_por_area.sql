-- Reversão da migration 20261217000000_perm05_edicao_por_area.sql
-- Tira as regras novas e devolve os três gatilhos ao que a SEG-02 deixou: volta a editar
-- o conteúdo e a mexer no painel apenas quem é admin (is_admin). Nenhum dado é alterado.
-- Rode à mão no SQL Editor.
begin;

do $$
declare r record; t text;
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
    foreach t in array array['Área edita ', 'Área vê ', 'Área cria ', 'Área altera ', 'Área apaga '] loop
      execute format('drop policy if exists %I on public.%I', t || r.tabela, r.tabela);
    end loop;
  end loop;
  foreach t in array array['comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe', 'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    execute format('drop policy if exists %I on public.%I', 'Presidência gerencia ' || t, t);
  end loop;
end $$;

drop policy if exists "Área edita processos seletivos" on public.processos_seletivos;
drop policy if exists "Admin e presidência editam eixos" on public.eixos;
drop policy if exists "Presidência edita perfis" on public.profiles;

-- gatilhos como estavam (SEG-02)
create or replace function public.guarda_profiles()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    if (new.id, new.is_admin, new.membro_id, new.cargo, new.username, new.created_at)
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
     and not public.is_admin(auth.uid()) then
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
     and not public.is_admin(auth.uid()) then
    if (to_jsonb(new) - array['status', 'concluida_em', 'updated_at'])
       is distinct from
       (to_jsonb(old) - array['status', 'concluida_em', 'updated_at']) then
      raise exception 'Só é possível alterar o status da tarefa' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop function if exists lida_interno.edita_conteudo(text);
drop function if exists lida_interno.apaga_conteudo(text);
drop function if exists lida_interno.edita_conteudo_geral();
drop function if exists lida_interno.eu_presidente();

commit;

notify pgrst, 'reload schema';
