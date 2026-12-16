-- TAR-02: quadro de tarefas único (aplicar depois da 20261210000002). Idempotente.
-- Só acrescenta: as tabelas "tarefas" e "tarefas_ecossistema" não mudam.
--
-- Como a segurança funciona: pela API as duas tabelas novas são SOMENTE LEITURA.
-- Criar, mover, editar, arquivar e excluir só pelas funções abaixo, que conferem o cargo.
-- Assim ninguém muda o status, o criador ou o responsável direto na tabela.
--
-- Base: src/lib/permissoesTarefas.ts (protótipo). Diferenças decididas depois:
-- admin e presidência podem tudo no quadro, e há arquivamento.
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261210000003_tar02_quadro_tarefas.sql
begin;

do $$
begin
  if to_regclass('public.pessoas_cargos') is null then
    raise exception 'Aplique antes a migration 20261210000002_perm02_areas_cargos.sql';
  end if;
end $$;

-- ============================================================
-- 1) Tabelas
-- ============================================================

create table if not exists public.quadro_tarefas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(btrim(titulo)) between 1 and 200),
  descricao text not null default '' check (length(descricao) <= 5000),
  prazo date,
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  status text not null
    check (status in ('pendente', 'recusada', 'a_fazer', 'em_andamento', 'revisao', 'concluido')),
  -- área dona da tarefa (a de destino, no caso de pedido).
  -- Vazia = tarefa da presidência: nenhuma direção vê nem mexe.
  area_id text references public.areas (id),
  -- vazio enquanto um pedido para a área não foi aprovado (ou se a conta foi removida)
  responsavel_id uuid references public.profiles (id) on delete set null,
  criador_id uuid references public.profiles (id) on delete set null,
  -- define quem revisa: tarefa dada a uma pessoa, a uma área ou a um grupo
  criada_para text not null check (criada_para in ('pessoa', 'area', 'grupo')),
  -- cartões criados de uma só vez têm o mesmo lote
  lote_id uuid not null default gen_random_uuid(),
  motivo_recusa text,
  comentario_revisao text,
  concluida_em timestamptz,
  -- arquivada = fora do quadro, com o histórico preservado
  arquivada_em timestamptz,
  arquivada_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- para quem aplicou uma versão anterior deste arquivo
alter table public.quadro_tarefas alter column area_id drop not null;
alter table public.quadro_tarefas add column if not exists arquivada_em timestamptz;
alter table public.quadro_tarefas add column if not exists arquivada_por uuid
  references public.profiles (id) on delete set null;

comment on table public.quadro_tarefas is
  'Quadro de tarefas do sistema novo. Escrita só pelas funções (criar_tarefas, mover_tarefa...)';

create index if not exists quadro_tarefas_responsavel on public.quadro_tarefas (responsavel_id);
create index if not exists quadro_tarefas_area on public.quadro_tarefas (area_id, status);
create index if not exists quadro_tarefas_criador on public.quadro_tarefas (criador_id);

create table if not exists public.quadro_tarefas_historico (
  id bigint generated always as identity primary key,
  tarefa_id uuid not null references public.quadro_tarefas (id) on delete cascade,
  autor_id uuid references public.profiles (id) on delete set null,
  acao text not null,
  status_anterior text,
  status_novo text not null,
  responsavel_id uuid references public.profiles (id) on delete set null,
  comentario text,
  -- na edição: os valores de antes
  detalhes jsonb,
  created_at timestamptz not null default now()
);

comment on table public.quadro_tarefas_historico is 'Quem fez o quê em cada tarefa do quadro';

create index if not exists quadro_tarefas_historico_tarefa
  on public.quadro_tarefas_historico (tarefa_id, id);

-- ============================================================
-- 2) Regras (funções internas, fora da API)
-- ============================================================

create or replace function lida_interno.pode_ver_tarefa(
  p_pessoa uuid, p_area text, p_status text, p_responsavel uuid, p_criador uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    lida_interno.eh_gestor_geral(p_pessoa)
    or lida_interno.dirige(p_pessoa, p_area)
    -- diretor acompanha o que pediu a outras áreas
    or (p_criador = p_pessoa and lida_interno.tem_cargo(p_pessoa, 'diretor'))
    -- os demais: só o que é seu, depois de aprovado; membro não vê nada
    or (p_responsavel = p_pessoa
        and p_status not in ('pendente', 'recusada')
        and lida_interno.tem_algum_cargo(p_pessoa)),
    false)
$$;

-- Quem é chamado a aprovar a entrega (admin e presidência também podem aprovar qualquer uma).
-- Tarefa criada para si mesmo não passa por revisão.
create or replace function lida_interno.revisores(t public.quadro_tarefas)
returns uuid[] language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lista uuid[];
begin
  if t.responsavel_id is null or t.responsavel_id = t.criador_id then
    return '{}';
  end if;

  if t.criada_para = 'pessoa' then
    v_lista := array[t.criador_id];
  elsif lida_interno.dirige(t.responsavel_id, t.area_id) then
    -- tarefa de diretor: a presidência
    select array_agg(pessoa_id) into v_lista
    from public.pessoas_cargos where cargo = 'presidente';
  else
    -- tarefa de colaborador: a direção da área
    select array_agg(pessoa_id) into v_lista
    from public.pessoas_cargos where cargo = 'diretor' and area_id = t.area_id;
  end if;

  -- ninguém revisa a própria entrega
  v_lista := array_remove(coalesce(v_lista, '{}'), t.responsavel_id);
  if cardinality(v_lista) = 0 then
    v_lista := array[t.criador_id];
  end if;

  -- só vale quem ainda enxerga a tarefa
  select coalesce(array_agg(x), '{}') into v_lista
  from unnest(v_lista) x
  where x is not null
    and lida_interno.pode_ver_tarefa(x, t.area_id, t.status, t.responsavel_id, t.criador_id);

  -- quem revisaria saiu do LIDA ou perdeu o cargo: presidência e direção da área
  if cardinality(v_lista) = 0 then
    select coalesce(array_agg(distinct pessoa_id), '{}') into v_lista
    from public.pessoas_cargos
    where (cargo = 'presidente' or (cargo = 'diretor' and area_id = t.area_id))
      and pessoa_id <> t.responsavel_id;
  end if;
  return v_lista;
end $$;

-- Ações que a pessoa pode fazer na tarefa, no status atual.
create or replace function lida_interno.acoes(p_pessoa uuid, t public.quadro_tarefas)
returns text[] language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_responsavel boolean := coalesce(t.responsavel_id = p_pessoa, false);
  v_criador boolean := coalesce(t.criador_id = p_pessoa, false);
  v_gerencia boolean;
  v_revisa boolean;
begin
  -- arquivada não anda: só restaurar ou excluir
  if t.arquivada_em is not null
     or not lida_interno.pode_ver_tarefa(p_pessoa, t.area_id, t.status, t.responsavel_id, t.criador_id) then
    return '{}';
  end if;
  -- admin e presidência: tudo o que o status permite, em qualquer tarefa
  if lida_interno.eh_gestor_geral(p_pessoa) then
    return case t.status
      when 'pendente' then array['aprovar_pedido', 'recusar_pedido']
      when 'recusada' then array['reenviar']
      when 'a_fazer' then array['iniciar']
      when 'em_andamento' then array['finalizar', 'voltar_a_fazer']
      when 'revisao' then array['aprovar_entrega', 'devolver']
      when 'concluido' then array['reabrir']
    end;
  end if;
  v_gerencia := lida_interno.dirige(p_pessoa, t.area_id);
  v_revisa := p_pessoa = any (lida_interno.revisores(t));

  case t.status
    when 'pendente' then
      if v_gerencia then return array['aprovar_pedido', 'recusar_pedido']; end if;
    when 'recusada' then
      if v_criador then return array['reenviar']; end if;
    when 'a_fazer' then
      if v_responsavel or v_gerencia then return array['iniciar']; end if;
    when 'em_andamento' then
      if v_responsavel then return array['finalizar', 'voltar_a_fazer']; end if;
      if v_gerencia then return array['voltar_a_fazer']; end if;
    when 'revisao' then
      if v_revisa then return array['aprovar_entrega', 'devolver']; end if;
    when 'concluido' then
      if v_revisa or (v_criador and v_gerencia) then return array['reabrir']; end if;
  end case;
  return '{}';
end $$;

-- Busca a tarefa travando a linha. Quem não pode ver recebe "não encontrada".
create or replace function lida_interno.tarefa_para_alterar(p_tarefa uuid)
returns public.quadro_tarefas language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t public.quadro_tarefas;
begin
  select * into t from public.quadro_tarefas where id = p_tarefa for update;
  if not found or not lida_interno.pode_ver_tarefa(
       auth.uid(), t.area_id, t.status, t.responsavel_id, t.criador_id) then
    raise exception 'Tarefa não encontrada' using errcode = '42501';
  end if;
  return t;
end $$;

-- Excluir e arquivar: admin e presidência, ou quem criou (na própria área, ou enquanto é pedido).
create or replace function lida_interno.pode_excluir(p_pessoa uuid, t public.quadro_tarefas)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    lida_interno.eh_gestor_geral(p_pessoa)
    or (t.criador_id = p_pessoa
        and (lida_interno.dirige(p_pessoa, t.area_id) or t.status in ('pendente', 'recusada'))),
    false)
$$;

-- Área usada nos cartões para grupos: a que a pessoa dirige, senão a em que colabora.
-- Sem nenhuma (presidente sem área), fica vazia.
create or replace function lida_interno.area_principal(p_pessoa uuid)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select c.area_id from public.pessoas_cargos c join public.areas a on a.id = c.area_id
  where c.pessoa_id = p_pessoa
  order by (c.cargo = 'diretor') desc, a.ordem limit 1
$$;

-- ============================================================
-- 3) Funções que a tela chama (supabase.rpc)
-- ============================================================

-- p_destino: 'pessoa' (p_pessoa + p_area), 'area' (p_area), 'time' (p_area),
--            'todos', 'diretores' ou 'presidente'.
-- Tarefa para várias pessoas cria um cartão para cada uma.
create or replace function public.criar_tarefas(
  p_titulo text,
  p_destino text,
  p_area text default null,
  p_pessoa uuid default null,
  p_descricao text default '',
  p_prazo date default null,
  p_prioridade text default 'media',
  p_pedir_aprovacao boolean default false
)
returns setof public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  v_gestor boolean := lida_interno.eh_gestor_geral(auth.uid());
  v_diretor boolean := lida_interno.tem_cargo(auth.uid(), 'diretor');
  v_dirige boolean := lida_interno.dirige(auth.uid(), p_area);
  v_permitido boolean;
  v_pedido boolean := false;
  v_lote uuid := gen_random_uuid();
  v_criada_para text;
  v_destinatario record;
  t public.quadro_tarefas;
  v_total integer := 0;
begin
  if v_eu is null or not (v_gestor or v_diretor) then
    raise exception 'Você não pode criar tarefas' using errcode = '42501';
  end if;
  if coalesce(btrim(p_titulo), '') = '' then
    raise exception 'Dê um título à tarefa' using errcode = '22023';
  end if;
  if p_destino is null
     or p_destino not in ('pessoa', 'area', 'time', 'todos', 'diretores', 'presidente') then
    raise exception 'Destino inválido' using errcode = '22023';
  end if;
  if p_destino in ('pessoa', 'area', 'time')
     and not exists (select 1 from public.areas where id = p_area) then
    raise exception 'Escolha a área' using errcode = '22023';
  end if;
  if p_destino = 'pessoa' and not lida_interno.da_area(p_pessoa, p_area) then
    raise exception 'Essa pessoa não é da área escolhida' using errcode = '22023';
  end if;

  -- quem pode criar para quem
  v_permitido := case p_destino
    when 'pessoa' then v_gestor
      -- diretor: para si ou para alguém do seu time (não para outro diretor da área)
      or (v_dirige and (p_pessoa = v_eu or not lida_interno.dirige(p_pessoa, p_area)))
    -- diretor só usa "área" para pedir a outra área
    when 'area' then v_gestor or not v_dirige
    when 'time' then v_dirige
    else v_gestor
  end;
  if not v_permitido then
    raise exception 'Você não pode criar tarefa para esse destino' using errcode = '42501';
  end if;

  -- nasce direto ou como pedido?
  -- (p_pessoa só conta no destino "pessoa"; nos outros é ignorado)
  if p_destino in ('pessoa', 'area') and not v_dirige
     and not (p_destino = 'pessoa' and p_pessoa = v_eu) then
    if lida_interno.tem_cargo(v_eu, 'presidente') then
      v_pedido := coalesce(p_pedir_aprovacao, false);   -- a presidência escolhe
    else
      v_pedido := not lida_interno.tem_cargo(v_eu, 'admin');
    end if;
  end if;

  if v_pedido then
    insert into public.quadro_tarefas
      (titulo, descricao, prazo, prioridade, status, area_id, responsavel_id, criador_id, criada_para, lote_id)
    values
      (btrim(p_titulo), coalesce(p_descricao, ''), p_prazo, coalesce(p_prioridade, 'media'), 'pendente',
       p_area, case when p_destino = 'pessoa' then p_pessoa end, v_eu, p_destino, v_lote)
    returning * into t;
    insert into public.quadro_tarefas_historico (tarefa_id, autor_id, acao, status_novo, responsavel_id)
    values (t.id, v_eu, 'pedir', t.status, t.responsavel_id);
    return next t;
    return;
  end if;

  v_criada_para := case
    when p_destino in ('pessoa', 'presidente') then 'pessoa'
    when p_destino in ('area', 'time') then 'area'
    else 'grupo'
  end;

  for v_destinatario in
    select p_pessoa as pessoa_id, p_area as area_id
     where p_destino = 'pessoa'
    union all
    -- só para a presidente: sem área, para nenhuma direção mexer
    select c.pessoa_id, null::text
      from public.pessoas_cargos c
     where p_destino = 'presidente' and c.cargo = 'presidente'
    union all
    select distinct c.pessoa_id, p_area
      from public.pessoas_cargos c
     where p_destino = 'area' and c.area_id = p_area and c.pessoa_id <> v_eu
    union all
    select c.pessoa_id, p_area
      from public.pessoas_cargos c
     where p_destino = 'time' and c.area_id = p_area and c.cargo = 'colaborador'
       and not lida_interno.dirige(c.pessoa_id, p_area) and c.pessoa_id <> v_eu
    union all
    select distinct c.pessoa_id, lida_interno.area_principal(c.pessoa_id)
      from public.pessoas_cargos c
     where p_destino = 'diretores' and c.cargo = 'diretor' and c.pessoa_id <> v_eu
    union all
    select distinct c.pessoa_id, lida_interno.area_principal(c.pessoa_id)
      from public.pessoas_cargos c
     where p_destino = 'todos' and c.cargo in ('presidente', 'diretor', 'colaborador')
       and c.pessoa_id <> v_eu
  loop
    insert into public.quadro_tarefas
      (titulo, descricao, prazo, prioridade, status, area_id, responsavel_id, criador_id, criada_para, lote_id)
    values
      (btrim(p_titulo), coalesce(p_descricao, ''), p_prazo, coalesce(p_prioridade, 'media'), 'a_fazer',
       v_destinatario.area_id, v_destinatario.pessoa_id, v_eu, v_criada_para, v_lote)
    returning * into t;
    insert into public.quadro_tarefas_historico (tarefa_id, autor_id, acao, status_novo, responsavel_id)
    values (t.id, v_eu, 'criar', t.status, t.responsavel_id);
    v_total := v_total + 1;
    return next t;
  end loop;

  if v_total = 0 then
    raise exception 'Não há ninguém nesse destino para receber a tarefa' using errcode = '22023';
  end if;
end $$;

-- Única forma de mudar o status.
-- p_acao: iniciar, voltar_a_fazer, finalizar, aprovar_entrega, devolver, reabrir,
--         aprovar_pedido, recusar_pedido, reenviar.
-- p_responsavel: só em aprovar_pedido. p_texto: motivo da recusa ou comentário da devolução.
create or replace function public.mover_tarefa(
  p_tarefa uuid,
  p_acao text,
  p_responsavel uuid default null,
  p_texto text default null
)
returns public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  v_texto text := nullif(btrim(p_texto), '');
  v_anterior text;
  t public.quadro_tarefas;
begin
  t := lida_interno.tarefa_para_alterar(p_tarefa);
  if p_acao is null or not (p_acao = any (lida_interno.acoes(v_eu, t))) then
    raise exception 'Você não tem permissão para fazer isso' using errcode = '42501';
  end if;
  if length(v_texto) > 2000 then
    raise exception 'Texto longo demais' using errcode = '22023';
  end if;
  v_anterior := t.status;

  case p_acao
    when 'iniciar' then t.status := 'em_andamento';
    when 'voltar_a_fazer' then t.status := 'a_fazer';
    when 'finalizar' then
      -- só vai direto para concluído o que a pessoa criou para si mesma
      t.status := case when t.responsavel_id = t.criador_id then 'concluido' else 'revisao' end;
      t.comentario_revisao := null;
    when 'aprovar_entrega' then
      t.status := 'concluido';
      t.comentario_revisao := null;
    when 'devolver' then
      t.status := 'em_andamento';
      t.comentario_revisao := v_texto;
    when 'reabrir' then t.status := 'em_andamento';
    when 'aprovar_pedido' then
      t.responsavel_id := coalesce(p_responsavel, t.responsavel_id);
      if t.responsavel_id is null or not lida_interno.da_area(t.responsavel_id, t.area_id) then
        raise exception 'Escolha um responsável da área' using errcode = '22023';
      end if;
      t.status := 'a_fazer';
    when 'recusar_pedido' then
      if v_texto is null then
        raise exception 'Escreva o motivo da recusa' using errcode = '22023';
      end if;
      t.status := 'recusada';
      t.motivo_recusa := v_texto;
    when 'reenviar' then
      t.status := 'pendente';
      t.motivo_recusa := null;
  end case;

  update public.quadro_tarefas set
    status = t.status,
    responsavel_id = t.responsavel_id,
    motivo_recusa = t.motivo_recusa,
    comentario_revisao = t.comentario_revisao,
    concluida_em = case when t.status = 'concluido' then now() end,
    updated_at = now()
  where id = t.id
  returning * into t;

  insert into public.quadro_tarefas_historico
    (tarefa_id, autor_id, acao, status_anterior, status_novo, responsavel_id, comentario)
  values (t.id, v_eu, p_acao, v_anterior, t.status, t.responsavel_id,
          case when p_acao in ('recusar_pedido', 'devolver') then v_texto end);

  return t;
end $$;

-- Envie todos os campos com o valor que devem ficar (prazo vazio = sem prazo).
-- p_responsavel vazio = mantém o atual.
create or replace function public.editar_tarefa(
  p_tarefa uuid,
  p_titulo text,
  p_descricao text,
  p_prazo date,
  p_prioridade text,
  p_responsavel uuid default null
)
returns public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  v_gerencia boolean;
  v_antes public.quadro_tarefas;
  t public.quadro_tarefas;
  v_responsavel uuid;
  v_status text;
begin
  v_antes := lida_interno.tarefa_para_alterar(p_tarefa);
  v_gerencia := lida_interno.eh_gestor_geral(v_eu) or lida_interno.dirige(v_eu, v_antes.area_id);

  -- concluída só admin e presidência editam; quem pediu, só enquanto não foi aprovada
  if (v_antes.status = 'concluido' and not lida_interno.eh_gestor_geral(v_eu))
     or not (v_gerencia
             or (v_antes.criador_id is not distinct from v_eu
                 and v_antes.status in ('pendente', 'recusada'))) then
    raise exception 'Você não pode editar esta tarefa' using errcode = '42501';
  end if;
  if v_antes.arquivada_em is not null then
    raise exception 'Restaure a tarefa antes de editar' using errcode = '22023';
  end if;
  if coalesce(btrim(p_titulo), '') = '' then
    raise exception 'Dê um título à tarefa' using errcode = '22023';
  end if;

  v_responsavel := coalesce(p_responsavel, v_antes.responsavel_id);
  v_status := v_antes.status;
  if v_responsavel is distinct from v_antes.responsavel_id then
    -- quem pediu para outra área não escolhe o responsável de lá
    if not v_gerencia
       or not (case when v_antes.area_id is null
                   -- tarefa da presidência só passa para outra presidente
                   then lida_interno.tem_cargo(v_responsavel, 'presidente')
                   else lida_interno.da_area(v_responsavel, v_antes.area_id)
              end) then
      raise exception 'Você não pode trocar o responsável por essa pessoa' using errcode = '42501';
    end if;
    -- a entrega em revisão era de outra pessoa
    if v_status = 'revisao' then v_status := 'a_fazer'; end if;
  end if;

  update public.quadro_tarefas set
    titulo = btrim(p_titulo),
    descricao = coalesce(p_descricao, ''),
    prazo = p_prazo,
    prioridade = coalesce(p_prioridade, v_antes.prioridade),
    responsavel_id = v_responsavel,
    status = v_status,
    updated_at = now()
  where id = p_tarefa
  returning * into t;

  insert into public.quadro_tarefas_historico
    (tarefa_id, autor_id, acao, status_anterior, status_novo, responsavel_id, detalhes)
  values (t.id, v_eu, 'editar', v_antes.status, t.status, t.responsavel_id,
          jsonb_build_object(
            'titulo', v_antes.titulo, 'descricao', v_antes.descricao, 'prazo', v_antes.prazo,
            'prioridade', v_antes.prioridade, 'responsavel_id', v_antes.responsavel_id));

  return t;
end $$;

-- Tira do quadro sem apagar nada. É o caminho normal; excluir é a exceção.
create or replace function public.arquivar_tarefa(p_tarefa uuid)
returns public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  t public.quadro_tarefas;
begin
  t := lida_interno.tarefa_para_alterar(p_tarefa);
  if not lida_interno.pode_excluir(v_eu, t) then
    raise exception 'Você não pode arquivar esta tarefa' using errcode = '42501';
  end if;
  if t.arquivada_em is not null then
    raise exception 'A tarefa já está arquivada' using errcode = '22023';
  end if;

  update public.quadro_tarefas
  set arquivada_em = now(), arquivada_por = v_eu, updated_at = now()
  where id = t.id
  returning * into t;

  insert into public.quadro_tarefas_historico
    (tarefa_id, autor_id, acao, status_anterior, status_novo, responsavel_id)
  values (t.id, v_eu, 'arquivar', t.status, t.status, t.responsavel_id);
  return t;
end $$;

-- Volta ao quadro na mesma coluna em que estava.
create or replace function public.restaurar_tarefa(p_tarefa uuid)
returns public.quadro_tarefas
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  t public.quadro_tarefas;
begin
  t := lida_interno.tarefa_para_alterar(p_tarefa);
  if not lida_interno.pode_excluir(v_eu, t) then
    raise exception 'Você não pode restaurar esta tarefa' using errcode = '42501';
  end if;
  if t.arquivada_em is null then
    raise exception 'A tarefa não está arquivada' using errcode = '22023';
  end if;

  update public.quadro_tarefas
  set arquivada_em = null, arquivada_por = null, updated_at = now()
  where id = t.id
  returning * into t;

  insert into public.quadro_tarefas_historico
    (tarefa_id, autor_id, acao, status_anterior, status_novo, responsavel_id)
  values (t.id, v_eu, 'restaurar', t.status, t.status, t.responsavel_id);
  return t;
end $$;

-- Apaga a tarefa e o histórico dela, sem volta.
create or replace function public.excluir_tarefa(p_tarefa uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := auth.uid();
  t public.quadro_tarefas;
begin
  t := lida_interno.tarefa_para_alterar(p_tarefa);
  if not lida_interno.pode_excluir(v_eu, t) then
    raise exception 'Você não pode excluir esta tarefa' using errcode = '42501';
  end if;
  delete from public.quadro_tarefas where id = t.id;
end $$;

-- ============================================================
-- 4) Permissões e regras de acesso (RLS)
-- ============================================================

revoke all on all functions in schema lida_interno from public, anon;
grant execute on function lida_interno.pode_ver_tarefa(uuid, text, text, uuid, uuid) to authenticated;

revoke all on function
  public.criar_tarefas(text, text, text, uuid, text, date, text, boolean),
  public.mover_tarefa(uuid, text, uuid, text),
  public.editar_tarefa(uuid, text, text, date, text, uuid),
  public.arquivar_tarefa(uuid),
  public.restaurar_tarefa(uuid),
  public.excluir_tarefa(uuid)
  from public, anon;
grant execute on function
  public.criar_tarefas(text, text, text, uuid, text, date, text, boolean),
  public.mover_tarefa(uuid, text, uuid, text),
  public.editar_tarefa(uuid, text, text, date, text, uuid),
  public.arquivar_tarefa(uuid),
  public.restaurar_tarefa(uuid),
  public.excluir_tarefa(uuid)
  to authenticated;

alter table public.quadro_tarefas enable row level security;
alter table public.quadro_tarefas_historico enable row level security;

-- Somente leitura pela API: sem insert, update nem delete.
revoke all on public.quadro_tarefas, public.quadro_tarefas_historico from anon, authenticated;
grant select on public.quadro_tarefas, public.quadro_tarefas_historico to authenticated;

drop policy if exists "Ver tarefas conforme o cargo" on public.quadro_tarefas;
create policy "Ver tarefas conforme o cargo" on public.quadro_tarefas
  for select to authenticated
  using (lida_interno.pode_ver_tarefa(auth.uid(), area_id, status, responsavel_id, criador_id));

-- a subconsulta respeita a regra acima
drop policy if exists "Ver histórico das tarefas visíveis" on public.quadro_tarefas_historico;
create policy "Ver histórico das tarefas visíveis" on public.quadro_tarefas_historico
  for select to authenticated
  using (exists (select 1 from public.quadro_tarefas t
                 where t.id = quadro_tarefas_historico.tarefa_id));

commit;

notify pgrst, 'reload schema';
