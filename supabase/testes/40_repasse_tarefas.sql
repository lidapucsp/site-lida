-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- TAR-04: repasse de tarefas. Inclui o que deve ser negado.
\set QUIET on

create schema teste;
create table teste.pessoas (apelido text primary key, id uuid not null default gen_random_uuid());
create sequence teste.passou;
grant usage on schema teste to anon, authenticated;
grant select on teste.pessoas to anon, authenticated;
grant usage on sequence teste.passou to anon, authenticated;

create function teste.id(p text) returns uuid language sql stable as
  $$ select id from teste.pessoas where apelido = p $$;

create function teste.ok(p_condicao boolean, p_nome text) returns void language plpgsql as $$
begin
  if p_condicao is not true then raise exception 'FALHOU: %', p_nome; end if;
  perform nextval('teste.passou');
end $$;

-- o comando tem de falhar com o código esperado (42501 = sem permissão, 22023 = dado inválido)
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

-- quantas linhas o comando afetou (o RLS filtra sem dar erro)
create function teste.linhas(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql; get diagnostics n = row_count; return n;
end $$;

create function teste.tarefa(p_titulo text, p_de text default null) returns uuid language sql stable as $$
  select id from public.quadro_tarefas
  where titulo = p_titulo and (p_de is null or responsavel_id = teste.id(p_de))
$$;
create function teste.status(p_id uuid) returns text language sql stable as
  $$ select status from public.quadro_tarefas where id = p_id $$;
create function teste.vejo(p_titulo text) returns integer language sql stable as
  $$ select count(*)::int from public.quadro_tarefas where titulo = p_titulo $$;

-- ------------------------------------------------------------
-- Pessoas: giovanna = presidente + diretora de Marketing
-- ------------------------------------------------------------
insert into teste.pessoas (apelido) values
  ('admin'), ('giovanna'), ('dir_acad'), ('dir_adm'), ('dir_tec'),
  ('col_acad1'), ('col_acad2'), ('col_adm'), ('col_mkt'), ('dupla'),
  ('membro'), ('admin_painel');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;

insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('admin', 'admin', null),
  ('giovanna', 'presidente', null),
  ('giovanna', 'diretor', 'marketing'),
  ('dir_acad', 'diretor', 'academico'),
  ('dir_adm', 'diretor', 'administrativo'),
  ('dir_tec', 'diretor', 'tecnologia'),
  ('col_acad1', 'colaborador', 'academico'),
  ('col_acad2', 'colaborador', 'academico'),
  ('col_adm', 'colaborador', 'administrativo'),
  ('col_mkt', 'colaborador', 'marketing'),
  ('dupla', 'colaborador', 'academico'),
  ('dupla', 'colaborador', 'marketing')
) v(a, c, ar);

create function teste.como(p text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', teste.id(p)::text, false)::text $$;

-- uma segunda direção em Acadêmico
insert into teste.pessoas (apelido) values ('dir_acad2');
insert into auth.users select id from teste.pessoas where apelido = 'dir_acad2';
insert into public.profiles (id, full_name) select id, apelido from teste.pessoas where apelido = 'dir_acad2';
insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('dir_acad2'), 'diretor', 'academico');

set role authenticated;

-- ------------------------------------------------------------
-- Repasse feliz: direção da área
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.t1', (select id from public.criar_tarefas('Repasse 1', 'pessoa', 'academico', teste.id('col_acad1'), '', '2027-02-01'))::text, false);
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.t1')::uuid, 'iniciar');

-- colaborador não repassa, nem a própria tarefa
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad2')) $$, 'colaborador não repassa a própria tarefa');
select teste.como('col_acad2');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad2')) $$, 'colaborador que não vê a tarefa recebe "não encontrada"');
select teste.como('membro');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad2')) $$, 'membro sem cargo não repassa');
select teste.como('dir_adm');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_adm')) $$, 'direção de outra área não repassa');
select teste.como('dir_acad2');
-- segunda direção da mesma área pode (ela dirige a área)
select teste.como('dir_acad');

-- negações do destino
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_adm')) $$, 'pessoa de outra área não recebe');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('membro')) $$, 'membro sem cargo não recebe');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('dir_acad2')) $$, 'direção não repassa para outro diretor da área');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad1')) $$, 'repassar para quem já é o responsável', '22023');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, null) $$, 'sem destinatário', '22023');
select teste.nega($$ select public.repassar_tarefa(gen_random_uuid(), teste.id('col_acad2')) $$, 'tarefa inexistente');

-- repasse certo
select teste.ok((public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad2'), 'Você assume')).responsavel_id = teste.id('col_acad2'),
  'direção repassa para colaborador da área');
select teste.ok((select repassada_por = teste.id('dir_acad') and repassada_em is not null from public.quadro_tarefas
  where id = current_setting('teste.t1')::uuid), 'guarda quem repassou e quando');
select teste.ok((select status from public.quadro_tarefas where id = current_setting('teste.t1')::uuid) = 'em_andamento', 'em andamento continua em andamento');
select teste.ok((select count(*) from public.quadro_tarefas_historico
  where tarefa_id = current_setting('teste.t1')::uuid and acao = 'repassar'
    and autor_id = teste.id('dir_acad') and responsavel_id = teste.id('col_acad2') and comentario = 'Você assume'
    and detalhes ->> 'de' = teste.id('col_acad1')::text and detalhes ->> 'para' = teste.id('col_acad2')::text) = 1,
  'histórico registra quem, de quem, para quem');
-- a direção pode passar para si
select teste.ok((public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('dir_acad'))).responsavel_id = teste.id('dir_acad'), 'direção repassa para si');
-- quem era responsável deixa de ver; o novo vê
select teste.como('col_acad1');
select teste.ok((select count(*) from public.quadro_tarefas where id = current_setting('teste.t1')::uuid) = 0, 'o antigo responsável deixa de ver a tarefa');
select teste.como('col_acad2');
select teste.ok((select count(*) from public.quadro_tarefas_historico where tarefa_id = current_setting('teste.t1')::uuid) = 0, 'nem o histórico');

-- ------------------------------------------------------------
-- Estados: só a fazer, em andamento e revisão
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.t2', (select id from public.criar_tarefas('Repasse 2', 'pessoa', 'academico', teste.id('col_acad1')))::text, false);
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.t2')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.t2')::uuid, 'finalizar');
select teste.como('dir_acad');
select teste.ok((public.repassar_tarefa(current_setting('teste.t2')::uuid, teste.id('col_acad2'))).status = 'a_fazer', 'em revisão, o repasse volta para A fazer');
select teste.como('col_acad2');
select public.mover_tarefa(current_setting('teste.t2')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.t2')::uuid, 'finalizar');
select teste.como('dir_acad');
select public.mover_tarefa(current_setting('teste.t2')::uuid, 'aprovar_entrega');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t2')::uuid, teste.id('col_acad1')) $$, 'concluída não se repassa', '22023');
select public.arquivar_tarefa(current_setting('teste.t1')::uuid);
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad1')) $$, 'arquivada não se repassa', '22023');
select public.restaurar_tarefa(current_setting('teste.t1')::uuid);

-- pedido ainda sem responsável: aprovar é o caminho
select teste.como('dir_adm');
select set_config('teste.pedido', (select id from public.criar_tarefas('Pedido', 'area', 'academico'))::text, false);
select teste.como('dir_acad');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.pedido')::uuid, teste.id('col_acad1')) $$, 'pedido pendente não se repassa', '22023');

-- ------------------------------------------------------------
-- Presidência e admin
-- ------------------------------------------------------------
select teste.como('giovanna');
select teste.ok((public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('dir_acad2'))).responsavel_id = teste.id('dir_acad2'),
  'presidente repassa até para outro diretor da área');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_adm')) $$, 'presidente também respeita a área');
select teste.como('admin');
select teste.ok((public.repassar_tarefa(current_setting('teste.t1')::uuid, teste.id('col_acad1'))).responsavel_id = teste.id('col_acad1'), 'admin repassa');

-- tarefa da presidência (sem área)
select teste.como('giovanna');
select set_config('teste.pres', (select id from public.criar_tarefas('Da presidência', 'presidente') where responsavel_id = teste.id('giovanna'))::text, false);
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.pres')::uuid, teste.id('col_acad1')) $$, 'tarefa sem área só vai para presidente');
select teste.como('dir_acad');
select teste.nega($$ select public.repassar_tarefa(current_setting('teste.pres')::uuid, teste.id('dir_acad')) $$, 'direção não vê a tarefa da presidência');

-- ------------------------------------------------------------
-- Outros caminhos limpam o "repassada por"; visitante não executa; API segue somente leitura
-- ------------------------------------------------------------
select teste.como('dir_acad');
select teste.ok((select repassada_por is null from public.quadro_tarefas where id = current_setting('teste.t1')::uuid) is false,
  'antes: t1 tem repasse registrado');
select public.editar_tarefa(current_setting('teste.t1')::uuid, 'Repasse 1', '', null, 'media', teste.id('col_acad2'));
select teste.ok((select repassada_por is null and repassada_em is null from public.quadro_tarefas where id = current_setting('teste.t1')::uuid),
  'trocar o responsável por "editar" limpa o repasse antigo');
select teste.nega($$ update public.quadro_tarefas set responsavel_id = teste.id('col_acad1') $$, 'API não altera responsável direto');
reset role;
set role anon;
select teste.nega($$ select public.repassar_tarefa(gen_random_uuid(), gen_random_uuid()) $$, 'visitante não repassa');
reset role;
