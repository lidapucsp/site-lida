-- TAR-07: avisar o responsável de uma tarefa por e-mail (função send-email, ação "aviso_tarefa"). Aditiva e idempotente.
-- Depende de 20261210000003_tar02_quadro_tarefas.sql (quadro) e de 20261224000002_mail02_envio.sql (log de envios).
-- Nenhuma tabela nova e nenhuma regra existente muda. Acrescenta três funções:
--   public.pode_avisar_tarefa(tarefa)            logado: "posso avisar?" (a tela usa para habilitar o botão e explicar)
--   public.reservar_aviso_tarefa(pessoa, tarefa) SÓ service_role (a função send-email): confere permissão e limite de
--                                                10 min, grava no histórico da tarefa e devolve o que o e-mail precisa
--   public.cancelar_aviso_tarefa(historico)      SÓ service_role: desfaz a reserva se o e-mail não saiu
-- Quem pode avisar: admin, presidência e a direção da ÁREA DA TAREFA (colaborador não). A tarefa precisa estar a fazer,
-- em andamento ou em revisão, não arquivada, com responsável que não seja quem avisa e com e-mail válido na conta.
-- O destinatário NUNCA vem do navegador: o e-mail é lido aqui, da conta do responsável da tarefa.
-- Fica no histórico (quadro_tarefas_historico): acao = 'avisar_email', autor_id = quem avisou, responsavel_id = quem recebeu.
-- Reversão: supabase/reversao/20261227000001_tar07_aviso_email.sql
begin;

do $$
begin
  if to_regclass('public.quadro_tarefas_historico') is null
     or to_regprocedure('lida_interno.pode_ver_tarefa(uuid,text,text,uuid,uuid)') is null then
    raise exception 'Aplique antes a migration 20261210000003_tar02_quadro_tarefas.sql';
  end if;
  if to_regclass('public.envios_email') is null then
    raise exception 'Aplique antes a migration 20261224000002_mail02_envio.sql';
  end if;
end $$;

-- Janela entre dois avisos da mesma tarefa para a mesma pessoa: 10 minutos
create or replace function lida_interno.aviso_tarefa_conferir(p_pessoa uuid, p_tarefa uuid, p_travar boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t public.quadro_tarefas;
  v_email text;
  v_ultimo timestamptz;
  v_espera integer;
begin
  if p_pessoa is null then
    return jsonb_build_object('ok', false, 'codigo', 'sem_permissao', 'motivo', 'Entre na sua conta para avisar por e-mail');
  end if;
  if p_travar then
    select * into t from public.quadro_tarefas where id = p_tarefa for update;
  else
    select * into t from public.quadro_tarefas where id = p_tarefa;
  end if;
  if not found then
    return jsonb_build_object('ok', false, 'codigo', 'nao_encontrada', 'motivo', 'Tarefa não encontrada');
  end if;

  if not (lida_interno.eh_gestor_geral(p_pessoa)
          or coalesce(public.is_admin(p_pessoa), false)
          or lida_interno.dirige(p_pessoa, t.area_id)) then
    -- quem nem enxerga a tarefa recebe o mesmo "não encontrada" de sempre
    if not lida_interno.pode_ver_tarefa(p_pessoa, t.area_id, t.status, t.responsavel_id, t.criador_id) then
      return jsonb_build_object('ok', false, 'codigo', 'nao_encontrada', 'motivo', 'Tarefa não encontrada');
    end if;
    return jsonb_build_object('ok', false, 'codigo', 'sem_permissao',
      'motivo', 'Só a direção da área, a presidência ou o admin avisam por e-mail');
  end if;
  if t.arquivada_em is not null then
    return jsonb_build_object('ok', false, 'codigo', 'estado', 'motivo', 'Restaure a tarefa antes de avisar');
  end if;
  if t.status not in ('a_fazer', 'em_andamento', 'revisao') then
    return jsonb_build_object('ok', false, 'codigo', 'estado',
      'motivo', 'Só dá para avisar de tarefa a fazer, em andamento ou em revisão');
  end if;
  if t.responsavel_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'estado', 'motivo', 'A tarefa ainda não tem responsável');
  end if;
  if t.responsavel_id = p_pessoa then
    return jsonb_build_object('ok', false, 'codigo', 'estado', 'motivo', 'A tarefa é sua: não há quem avisar');
  end if;

  select u.email into v_email from auth.users u where u.id = t.responsavel_id;
  if v_email is null or v_email !~ '^[^[:space:]@<>(),;:"]+@[^[:space:]@<>(),;:"]+\.[^[:space:]@<>(),;:"]{2,}$' then
    return jsonb_build_object('ok', false, 'codigo', 'sem_email',
      'motivo', 'A conta do responsável não tem e-mail válido, então o aviso não pode ser enviado');
  end if;

  select max(h.created_at) into v_ultimo from public.quadro_tarefas_historico h
  where h.tarefa_id = t.id and h.acao = 'avisar_email' and h.responsavel_id = t.responsavel_id
    and h.created_at > clock_timestamp() - interval '10 minutes';
  if v_ultimo is not null then
    v_espera := greatest(1, ceil(extract(epoch from (v_ultimo + interval '10 minutes' - clock_timestamp())) / 60)::integer);
    return jsonb_build_object('ok', false, 'codigo', 'limite', 'espera_min', v_espera,
      'motivo', format('Esta pessoa já foi avisada desta tarefa há pouco. Tente de novo em %s min', v_espera));
  end if;

  return jsonb_build_object('ok', true, 'titulo', t.titulo, 'prazo', t.prazo, 'status', t.status,
    'responsavel_id', t.responsavel_id, 'email', v_email);
end $$;

create or replace function public.pode_avisar_tarefa(p_tarefa uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  -- não devolve o e-mail: só se pode e, se não, por quê
  select jsonb_build_object('pode', (r ->> 'ok')::boolean) || (r - 'ok' - 'email' - 'titulo' - 'prazo' - 'status' - 'responsavel_id')
  from (select lida_interno.aviso_tarefa_conferir(auth.uid(), p_tarefa, false) as r) x
$$;

create or replace function public.reservar_aviso_tarefa(p_pessoa uuid, p_tarefa uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
  v_id bigint;
begin
  v := lida_interno.aviso_tarefa_conferir(p_pessoa, p_tarefa, true);   -- trava a tarefa: dois cliques não passam juntos
  if not (v ->> 'ok')::boolean then return v; end if;
  insert into public.quadro_tarefas_historico (tarefa_id, autor_id, acao, status_novo, responsavel_id)
  values (p_tarefa, p_pessoa, 'avisar_email', v ->> 'status', (v ->> 'responsavel_id')::uuid)
  returning id into v_id;
  return v || jsonb_build_object(
    'historico_id', v_id,
    'responsavel_nome', (select full_name from public.profiles where id = (v ->> 'responsavel_id')::uuid),
    'quem_nome', (select full_name from public.profiles where id = p_pessoa));
end $$;

create or replace function public.cancelar_aviso_tarefa(p_historico bigint)
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.quadro_tarefas_historico where id = p_historico and acao = 'avisar_email'
$$;

revoke all on function lida_interno.aviso_tarefa_conferir(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.pode_avisar_tarefa(uuid) from public, anon;
grant execute on function public.pode_avisar_tarefa(uuid) to authenticated;
revoke all on function public.reservar_aviso_tarefa(uuid, uuid) from public, anon, authenticated;
revoke all on function public.cancelar_aviso_tarefa(bigint) from public, anon, authenticated;
grant execute on function public.reservar_aviso_tarefa(uuid, uuid) to service_role;
grant execute on function public.cancelar_aviso_tarefa(bigint) to service_role;

commit;

notify pgrst, 'reload schema';
