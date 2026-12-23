-- TAR-04: repasse de tarefa entre pessoas da área (aplicar depois da 20261210000003). Idempotente.
-- Só acrescenta: duas colunas, um gatilho e uma função. Nenhuma regra existente é alterada.
--
-- Quem repassa: direção da área da tarefa, presidência e admin. Colaborador não repassa.
-- Para quem: alguém da mesma área (tarefa da presidência, sem área: só outra presidente).
-- Direção da área só repassa para si ou para colaborador (não para outro diretor), como no criar.
-- Fica registrado no histórico: quem repassou, de quem, para quem e quando.
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261224000001_tar04_redistribuicao_prazos.sql
begin;

do $$
begin
  if to_regclass('public.quadro_tarefas') is null then
    raise exception 'Aplique antes a migration 20261210000003_tar02_quadro_tarefas.sql';
  end if;
end $$;

-- Último repasse (para o cartão mostrar sem ler o histórico inteiro)
alter table public.quadro_tarefas add column if not exists repassada_por uuid
  references public.profiles (id) on delete set null;
alter table public.quadro_tarefas add column if not exists repassada_em timestamptz;

-- Se o responsável mudar por outro caminho (editar, aprovar pedido), o "repassada por" antigo
-- deixaria de ser verdade: limpa.
create or replace function lida_interno.limpa_repasse()
returns trigger language plpgsql as $$
begin
  if new.responsavel_id is distinct from old.responsavel_id
     and new.repassada_em is not distinct from old.repassada_em then
    new.repassada_por := null;
    new.repassada_em := null;
  end if;
  return new;
end $$;

drop trigger if exists quadro_tarefas_limpa_repasse on public.quadro_tarefas;
create trigger quadro_tarefas_limpa_repasse
  before update of responsavel_id on public.quadro_tarefas
  for each row execute function lida_interno.limpa_repasse();

-- Quem pode repassar esta tarefa e para quem. Devolve null se pode, ou o motivo da negação.
create or replace function lida_interno.motivo_sem_repasse(
  p_pessoa uuid, t public.quadro_tarefas, p_novo uuid)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (lida_interno.eh_gestor_geral(p_pessoa) or lida_interno.dirige(p_pessoa, t.area_id)) then
    return 'Só a direção da área, a presidência ou o admin repassam tarefas';
  end if;
  if t.arquivada_em is not null then
    return 'Restaure a tarefa antes de repassar';
  end if;
  if t.status not in ('a_fazer', 'em_andamento', 'revisao') then
    return 'Só dá para repassar tarefa que está em andamento, a fazer ou em revisão';
  end if;
  if p_novo is null or p_novo is not distinct from t.responsavel_id then
    return 'Escolha outra pessoa para receber a tarefa';
  end if;
  if t.area_id is null then
    if not lida_interno.tem_cargo(p_novo, 'presidente') then
      return 'Tarefa da presidência só passa para outra presidente';
    end if;
  else
    if not lida_interno.da_area(p_novo, t.area_id) then
      return 'Essa pessoa não é da área da tarefa';
    end if;
    -- só presidência/admin passam para outro diretor da área
    if not lida_interno.eh_gestor_geral(p_pessoa)
       and p_novo <> p_pessoa and lida_interno.dirige(p_novo, t.area_id) then
      return 'A direção repassa para si ou para colaborador da área';
    end if;
  end if;
  return null;
end $$;

create or replace function public.repassar_tarefa(
  p_tarefa uuid,
  p_responsavel uuid,
  p_comentario text default null
)
returns public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  v_texto text := nullif(btrim(p_comentario), '');
  v_motivo text;
  v_antes public.quadro_tarefas;
  t public.quadro_tarefas;
  v_status text;
begin
  v_antes := lida_interno.tarefa_para_alterar(p_tarefa);
  v_motivo := lida_interno.motivo_sem_repasse(v_eu, v_antes, p_responsavel);
  if v_motivo is not null then
    -- falta de permissão x dado errado: o código diz qual
    raise exception '%', v_motivo using errcode =
      case when v_motivo like 'Só a direção%' or v_motivo like 'Tarefa da presidência%'
                or v_motivo like 'Essa pessoa não é%' or v_motivo like 'A direção repassa%'
           then '42501' else '22023' end;
  end if;
  if length(v_texto) > 2000 then
    raise exception 'Texto longo demais' using errcode = '22023';
  end if;

  -- a entrega em revisão era de outra pessoa
  v_status := case when v_antes.status = 'revisao' then 'a_fazer' else v_antes.status end;

  update public.quadro_tarefas set
    responsavel_id = p_responsavel,
    status = v_status,
    comentario_revisao = case when v_antes.status = 'revisao' then null else comentario_revisao end,
    repassada_por = v_eu,
    repassada_em = clock_timestamp(),
    updated_at = now()
  where id = v_antes.id
  returning * into t;

  insert into public.quadro_tarefas_historico
    (tarefa_id, autor_id, acao, status_anterior, status_novo, responsavel_id, comentario, detalhes)
  values (t.id, v_eu, 'repassar', v_antes.status, t.status, t.responsavel_id, v_texto,
          jsonb_build_object('de', v_antes.responsavel_id, 'para', t.responsavel_id));

  return t;
end $$;

revoke all on function lida_interno.motivo_sem_repasse(uuid, public.quadro_tarefas, uuid) from public, anon;
revoke all on function public.repassar_tarefa(uuid, uuid, text) from public, anon;
grant execute on function public.repassar_tarefa(uuid, uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';
