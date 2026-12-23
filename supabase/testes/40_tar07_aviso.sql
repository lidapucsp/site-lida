-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- TAR-07: aviso por e-mail ao responsável. Inclui o que deve ser negado.
\set QUIET on

create schema teste;
create table teste.pessoas (apelido text primary key, id uuid not null default gen_random_uuid());
create sequence teste.passou;
grant usage on schema teste to anon, authenticated, service_role;
grant select on teste.pessoas to anon, authenticated, service_role;
grant usage on sequence teste.passou to anon, authenticated, service_role;

create function teste.id(p text) returns uuid language sql stable as
  $$ select id from teste.pessoas where apelido = p $$;
create function teste.como(p text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', teste.id(p)::text, false)::text $$;
create function teste.ok(p_condicao boolean, p_nome text) returns void language plpgsql as $$
begin
  if p_condicao is not true then raise exception 'FALHOU: %', p_nome; end if;
  perform nextval('teste.passou');
end $$;
create function teste.nega(p_sql text, p_nome text, p_codigo text default '42501')
returns void language plpgsql as $$
declare v_codigo text; v_msg text;
begin
  begin
    execute p_sql;
  exception when others then
    v_codigo := sqlstate; v_msg := sqlerrm;
  end;
  if v_codigo is null then raise exception 'FALHOU (deveria negar): %', p_nome; end if;
  if v_codigo <> p_codigo then
    raise exception 'FALHOU: % (erro % em vez de %: %)', p_nome, v_codigo, p_codigo, v_msg;
  end if;
  perform nextval('teste.passou');
end $$;

-- o Supabase real tem auth.users.email; o simulado só tem o id
alter table auth.users add column if not exists email text;

insert into teste.pessoas (apelido) values
  ('admin_painel'), ('giovanna'), ('dir_acad'), ('dir_adm'), ('col_acad1'), ('col_acad2'), ('col_sem_email'), ('membro');
insert into auth.users (id, email)
  select id, case when apelido = 'col_sem_email' then null else apelido || '@exemplo.test' end from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, initcap(apelido), apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('giovanna', 'presidente', null),
  ('dir_acad', 'diretor', 'academico'),
  ('dir_adm', 'diretor', 'administrativo'),
  ('col_acad1', 'colaborador', 'academico'),
  ('col_acad2', 'colaborador', 'academico'),
  ('col_sem_email', 'colaborador', 'academico')
) v(a, c, ar);

-- tarefas criadas como a direção (pelas funções reais)
set role authenticated;
select teste.como('dir_acad');
select set_config('teste.t1', (select id from public.criar_tarefas('Aviso 1', 'pessoa', 'academico', teste.id('col_acad1'), '', '2027-03-01'))::text, false);
select set_config('teste.t2', (select id from public.criar_tarefas('Aviso sem email', 'pessoa', 'academico', teste.id('col_sem_email'), '', null))::text, false);
select set_config('teste.t3', (select id from public.criar_tarefas('Aviso pedido', 'area', 'tecnologia', null, '', null, 'media', true))::text, false);

-- ------------------------------------------------------------
-- pode_avisar_tarefa (o que a tela consulta)
-- ------------------------------------------------------------
select teste.ok((public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'pode')::boolean, 'direção da área pode avisar');
select teste.ok(not (public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ? 'email'), 'a consulta não devolve e-mail');
select teste.ok(public.pode_avisar_tarefa(current_setting('teste.t2')::uuid) ->> 'codigo' = 'sem_email', 'conta sem e-mail: motivo claro');
select teste.como('giovanna');
select teste.ok(public.pode_avisar_tarefa(current_setting('teste.t3')::uuid) ->> 'codigo' = 'estado', 'pedido pendente (sem responsável) não é avisável');
select teste.como('dir_adm');
select teste.ok(public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'codigo' = 'nao_encontrada', 'direção de outra área nem vê a tarefa');
select teste.como('col_acad1');
select teste.ok(not (public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'pode')::boolean, 'colaborador responsável não avisa');
select teste.como('membro');
select teste.ok(not (public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'pode')::boolean, 'membro sem cargo não avisa');
select teste.como('giovanna');
select teste.ok((public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'pode')::boolean, 'presidente pode avisar');
select teste.como('admin_painel');
select teste.ok((public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) ->> 'pode')::boolean, 'admin do painel pode avisar');
select teste.ok(public.pode_avisar_tarefa(gen_random_uuid()) ->> 'codigo' = 'nao_encontrada', 'tarefa inexistente');

-- ------------------------------------------------------------
-- reservar / cancelar: só o service_role
-- ------------------------------------------------------------
select teste.nega($$ select public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t1')::uuid) $$, 'logado não chama reservar_aviso_tarefa');
select teste.nega($$ select public.cancelar_aviso_tarefa(1) $$, 'logado não chama cancelar_aviso_tarefa');
set role anon;
select teste.nega($$ select public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t1')::uuid) $$, 'visitante não chama reservar_aviso_tarefa');
select teste.nega($$ select public.pode_avisar_tarefa(current_setting('teste.t1')::uuid) $$, 'visitante não chama pode_avisar_tarefa');
reset role;

set role service_role;
-- negações pelo caminho da função (o service_role passa o id da pessoa já conferido pelo token)
select teste.ok(public.reservar_aviso_tarefa(teste.id('col_acad2'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'nao_encontrada',
  'colaborador de outra pessoa não vê a tarefa: não encontrada');
select teste.ok(public.reservar_aviso_tarefa(teste.id('membro'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'nao_encontrada', 'membro: não encontrada');
select teste.ok(public.reservar_aviso_tarefa(teste.id('dir_adm'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'nao_encontrada', 'direção de outra área: não encontrada');
select teste.ok(public.reservar_aviso_tarefa(teste.id('col_acad1'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'sem_permissao', 'colaborador responsável vê, mas não avisa');
select teste.ok(public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t2')::uuid) ->> 'codigo' = 'sem_email', 'sem e-mail válido: recusa');
select teste.ok(public.reservar_aviso_tarefa(teste.id('giovanna'), current_setting('teste.t3')::uuid) ->> 'codigo' = 'estado', 'sem responsável: recusa');
select teste.ok((select count(*) from public.quadro_tarefas_historico where acao = 'avisar_email') = 0, 'recusas não gravam nada');

-- caminho feliz
select set_config('teste.r1', public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t1')::uuid)::text, false);
select teste.ok((current_setting('teste.r1')::jsonb ->> 'ok')::boolean, 'direção da área reserva o aviso');
select teste.ok(current_setting('teste.r1')::jsonb ->> 'email' = 'col_acad1@exemplo.test', 'o e-mail vem da conta do responsável');
select teste.ok(current_setting('teste.r1')::jsonb ->> 'quem_nome' = 'Dir_Acad' and current_setting('teste.r1')::jsonb ->> 'titulo' = 'Aviso 1'
  and current_setting('teste.r1')::jsonb ->> 'prazo' = '2027-03-01', 'devolve título, prazo e quem avisou');
select teste.ok((select count(*) from public.quadro_tarefas_historico
  where tarefa_id = current_setting('teste.t1')::uuid and acao = 'avisar_email'
    and autor_id = teste.id('dir_acad') and responsavel_id = teste.id('col_acad1')) = 1, 'o histórico registra quem avisou e quem recebeu');

-- limite de 10 minutos
select teste.ok(public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'limite', 'segundo aviso em seguida: recusado');
select teste.ok(public.reservar_aviso_tarefa(teste.id('giovanna'), current_setting('teste.t1')::uuid) ->> 'codigo' = 'limite', 'o limite vale para a tarefa+pessoa, não para quem avisa');
select teste.ok((select count(*) from public.quadro_tarefas_historico where acao = 'avisar_email') = 1, 'a recusa não gravou outro registro');
select teste.ok((public.reservar_aviso_tarefa(teste.id('giovanna'), current_setting('teste.t1')::uuid) ->> 'espera_min')::int between 1 and 10, 'a recusa diz quantos minutos faltam');
reset role;

-- passados 10 minutos, pode de novo
update public.quadro_tarefas_historico set created_at = now() - interval '11 minutes' where acao = 'avisar_email';
set role service_role;
select teste.ok((public.reservar_aviso_tarefa(teste.id('giovanna'), current_setting('teste.t1')::uuid) ->> 'ok')::boolean, 'depois de 10 minutos pode avisar de novo (presidente)');

-- cancelar desfaz só a reserva; não apaga outras ações
select set_config('teste.h', (select max(id) from public.quadro_tarefas_historico where acao = 'avisar_email')::text, false);
select public.cancelar_aviso_tarefa(current_setting('teste.h')::bigint);
select teste.ok((select count(*) from public.quadro_tarefas_historico where id = current_setting('teste.h')::bigint) = 0, 'cancelar apaga a reserva');
select public.cancelar_aviso_tarefa((select min(id) from public.quadro_tarefas_historico where acao = 'criar'));
select teste.ok((select count(*) from public.quadro_tarefas_historico where acao = 'criar') >= 1, 'cancelar não apaga outras ações do histórico');
-- com a reserva cancelada e o aviso antigo fora da janela, pode avisar de novo
select teste.ok((public.reservar_aviso_tarefa(teste.id('dir_acad'), current_setting('teste.t1')::uuid) ->> 'ok')::boolean, 'cancelado o aviso, libera novo aviso');
reset role;

-- estados: arquivada e concluída não recebem aviso
select teste.como('dir_acad');
set role authenticated;
select public.arquivar_tarefa(current_setting('teste.t2')::uuid);
select teste.como('giovanna');
select teste.ok(public.pode_avisar_tarefa(current_setting('teste.t2')::uuid) ->> 'codigo' = 'estado', 'tarefa arquivada não recebe aviso');
reset role;
