-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- Cada teste entra como uma pessoa, pelo papel "authenticated", igual à API.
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

select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'diretor') $$,
  'diretor sem área é recusado', '23514');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'presidente', 'marketing') $$,
  'presidente com área é recusado', '23514');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('dupla'), 'colaborador', 'marketing') $$,
  'cargo repetido é recusado', '23505');

create function teste.como(p text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', teste.id(p)::text, false)::text $$;

-- ------------------------------------------------------------
-- Visitante (sem login): nada
-- ------------------------------------------------------------
set role anon;
select teste.nega($$ select * from public.quadro_tarefas $$, 'visitante não lê tarefas');
select teste.nega($$ select * from public.quadro_tarefas_historico $$, 'visitante não lê histórico');
select teste.nega($$ select * from public.pessoas_cargos $$, 'visitante não lê cargos');
select teste.nega($$ select * from public.areas $$, 'visitante não lê áreas');
select teste.nega($$ select public.criar_tarefas('x', 'todos') $$, 'visitante não cria');
select teste.nega($$ select public.mover_tarefa(gen_random_uuid(), 'iniciar') $$, 'visitante não move');
select teste.nega($$ select public.excluir_tarefa(gen_random_uuid()) $$, 'visitante não exclui');
select teste.nega($$ select public.arquivar_tarefa(gen_random_uuid()) $$, 'visitante não arquiva');
select teste.nega($$ select public.restaurar_tarefa(gen_random_uuid()) $$, 'visitante não restaura');
reset role;
set role authenticated;

-- ------------------------------------------------------------
-- Cargos: quem vê e quem mexe
-- ------------------------------------------------------------
select teste.como('membro');
select teste.ok((select count(*) from public.pessoas_cargos) = 0, 'membro não vê cargos dos outros');
select teste.ok((select count(*) from public.areas) = 5, 'logado vê as 5 áreas');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'admin') $$,
  'membro não se torna admin');
select teste.como('col_acad1');
select teste.ok((select count(*) from public.pessoas_cargos) = 12, 'quem tem cargo vê o organograma');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('col_acad1'), 'diretor', 'academico') $$,
  'colaborador não se promove a diretor');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set cargo = 'diretor' where pessoa_id = teste.id('col_acad1') $$) = 0,
  'colaborador não altera o próprio cargo');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where pessoa_id = teste.id('dir_acad') $$) = 0,
  'colaborador não tira cargo de ninguém');
select teste.nega($$ insert into public.areas (id, nome) values ('x', 'X') $$, 'colaborador não cria área');
-- presidência distribui cargos, menos o de admin
select teste.como('giovanna');
select teste.ok(teste.linhas($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'colaborador', 'parcerias') $$) = 1,
  'presidente dá cargo');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set cargo = 'diretor' where pessoa_id = teste.id('membro') $$) = 1,
  'presidente muda cargo');
select teste.nega($$ update public.pessoas_cargos set cargo = 'admin', area_id = null where pessoa_id = teste.id('membro') $$,
  'presidente não transforma cargo em admin');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where pessoa_id = teste.id('membro') $$) = 1,
  'presidente tira cargo');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'admin') $$,
  'presidente não concede admin');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('giovanna'), 'admin') $$,
  'nem a si mesma');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where cargo = 'admin' $$) = 0,
  'presidente não remove admin');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set cargo = 'presidente' where cargo = 'admin' $$) = 0,
  'presidente não rebaixa admin');
select teste.como('dir_acad');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'colaborador', 'academico') $$,
  'diretor não distribui cargos');
select teste.como('admin');
select teste.ok(teste.linhas($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'colaborador', 'parcerias') $$) = 1,
  'admin dá cargo');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where pessoa_id = teste.id('membro') $$) = 1,
  'admin tira cargo');
select teste.ok(teste.linhas($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'admin') $$) = 1,
  'admin concede admin');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where pessoa_id = teste.id('membro') $$) = 1,
  'admin remove admin');
select teste.como('admin_painel');
select teste.ok(teste.linhas($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'colaborador', 'parcerias') $$) = 1,
  'admin do painel atual dá cargo');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where pessoa_id = teste.id('membro') $$) = 1,
  'admin do painel atual tira cargo');
select teste.nega($$ select public.criar_tarefas('x', 'todos') $$,
  'admin do painel atual sem cargo novo não cria tarefa');

-- ------------------------------------------------------------
-- Colaborador e membro não criam
-- ------------------------------------------------------------
select teste.como('col_acad1');
select teste.nega($$ select public.criar_tarefas('x', 'pessoa', 'academico', teste.id('col_acad1')) $$, 'colaborador não cria nem para si');
select teste.nega($$ select public.criar_tarefas('x', 'area', 'administrativo') $$, 'colaborador não pede a outra área');
select teste.como('membro');
select teste.nega($$ select public.criar_tarefas('x', 'pessoa', 'academico', teste.id('col_acad1')) $$, 'membro não cria');

-- ------------------------------------------------------------
-- Diretor: para quem pode criar
-- ------------------------------------------------------------
select teste.como('dir_acad');
select teste.ok((select count(*) from public.criar_tarefas('Resumo', 'pessoa', 'academico', teste.id('col_acad1'))) = 1,
  'diretor cria para uma pessoa do time');
select teste.ok((select count(*) from public.criar_tarefas('Minha', 'pessoa', 'academico', teste.id('dir_acad'))) = 1,
  'diretor cria para si');
select teste.ok((select count(*) from public.criar_tarefas('Do time', 'time', 'academico')) = 3,
  'time = um cartão para cada colaborador, sem o diretor');
select teste.ok((select count(distinct lote_id) = 1 and bool_and(status = 'a_fazer' and criada_para = 'area')
  from public.quadro_tarefas where titulo = 'Do time'), 'cartões do time: mesmo lote, em A fazer');
select teste.nega($$ select public.criar_tarefas('x', 'pessoa', 'administrativo', teste.id('col_adm')) $$, 'diretor não cria para pessoa de outra área');
select teste.nega($$ select public.criar_tarefas('x', 'pessoa', 'administrativo', teste.id('dir_acad')) $$, 'pessoa fora da área informada', '22023');
select teste.nega($$ select public.criar_tarefas('x', 'time', 'administrativo') $$, 'diretor não cria para o time alheio');
select teste.nega($$ select public.criar_tarefas('x', 'area', 'academico') $$, 'diretor não usa "área" na própria (usa time)');
select teste.nega($$ select public.criar_tarefas('x', 'todos') $$, 'diretor não cria para todos');
select teste.nega($$ select public.criar_tarefas('x', 'diretores') $$, 'diretor não cria para os diretores');
select teste.nega($$ select public.criar_tarefas('x', 'presidente') $$, 'diretor não cria para a presidente');
select teste.nega($$ select public.criar_tarefas('  ', 'time', 'academico') $$, 'título vazio', '22023');
select teste.nega($$ select public.criar_tarefas('x', 'qualquer') $$, 'destino inexistente', '22023');
select teste.nega($$ select public.criar_tarefas('x', null) $$, 'destino vazio', '22023');
select teste.nega($$ select public.criar_tarefas('x', 'area', 'nao_existe') $$, 'área inexistente', '22023');
select teste.nega($$ select public.criar_tarefas('x', 'time', 'academico', p_prioridade => 'urgente') $$, 'prioridade inválida', '23514');

-- ------------------------------------------------------------
-- Escrita direta pela API: tudo negado
-- ------------------------------------------------------------
select teste.como('col_acad1');
select teste.nega($$ update public.quadro_tarefas set status = 'concluido' $$, 'colaborador não muda status direto');
select teste.nega($$ update public.quadro_tarefas set criador_id = auth.uid() $$, 'colaborador não vira criador');
select teste.nega($$ delete from public.quadro_tarefas $$, 'colaborador não apaga direto');
select teste.nega($$ insert into public.quadro_tarefas (titulo, status, area_id, responsavel_id, criador_id, criada_para)
  values ('x', 'concluido', 'academico', auth.uid(), auth.uid(), 'pessoa') $$, 'colaborador não insere direto');
select teste.nega($$ insert into public.quadro_tarefas_historico (tarefa_id, acao, status_novo)
  values (teste.tarefa('Resumo'), 'aprovar_entrega', 'concluido') $$, 'colaborador não forja histórico');
select teste.nega($$ delete from public.quadro_tarefas_historico $$, 'colaborador não apaga histórico');
select teste.como('admin');
select teste.nega($$ update public.quadro_tarefas set status = 'concluido' $$, 'nem o admin escreve direto na tabela');
select teste.como('col_acad1');
select teste.nega($$ select lida_interno.revisores(null::public.quadro_tarefas) $$, 'função interna não é chamável');
select teste.nega($$ select lida_interno.tarefa_para_alterar(teste.tarefa('Resumo')) $$, 'função interna de busca não é chamável');

-- ------------------------------------------------------------
-- Quem vê
-- ------------------------------------------------------------
select teste.como('col_acad1');
select teste.ok((select count(*) from public.quadro_tarefas) = 2, 'colaborador vê só as 2 dele');
select teste.ok(teste.vejo('Minha') = 0, 'colaborador não vê a do diretor');
select teste.como('col_acad2');
select teste.ok(teste.vejo('Resumo') = 0, 'colaborador não vê a do colega');
select teste.ok((select count(*) from public.quadro_tarefas_historico) = 1, 'e só o histórico das dele');
select teste.como('dir_acad');
select teste.ok((select count(*) from public.quadro_tarefas) = 5, 'diretor vê a área toda');
select teste.como('dir_adm');
select teste.ok((select count(*) from public.quadro_tarefas) = 0, 'diretor de outra área não vê');
select teste.nega($$ select public.mover_tarefa((select id from public.quadro_tarefas limit 1), 'iniciar') $$, 'nem move');
select teste.como('giovanna');
select teste.ok((select count(*) from public.quadro_tarefas) = 5, 'presidente vê tudo');
select teste.como('admin');
select teste.ok((select count(*) from public.quadro_tarefas) = 5, 'admin vê tudo');
select teste.como('membro');
select teste.ok((select count(*) from public.quadro_tarefas) = 0, 'membro não vê nada');
select teste.como('admin_painel');
select teste.ok((select count(*) from public.quadro_tarefas) = 0, 'is_admin sozinho não abre o quadro');

-- ------------------------------------------------------------
-- Revisão: tarefa para uma pessoa -> quem criou aprova
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.resumo', teste.tarefa('Resumo')::text, false);
select teste.como('col_acad2');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'iniciar') $$, 'colega não inicia');
select teste.como('col_acad1');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'finalizar') $$, 'não finaliza sem iniciar');
select teste.ok((public.mover_tarefa(current_setting('teste.resumo')::uuid, 'iniciar')).status = 'em_andamento', 'responsável inicia');
select teste.como('dir_acad');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'finalizar') $$, 'só o responsável envia para revisão');
select teste.como('col_acad1');
select teste.ok((public.mover_tarefa(current_setting('teste.resumo')::uuid, 'finalizar')).status = 'revisao', 'finalizar leva à revisão');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'aprovar_entrega') $$, 'colaborador não aprova a própria entrega');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'devolver') $$, 'nem devolve');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'reabrir') $$, 'nem reabre');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.resumo')::uuid, 'x', '', null, 'media') $$, 'colaborador não edita');
select teste.nega($$ select public.excluir_tarefa(current_setting('teste.resumo')::uuid) $$, 'colaborador não exclui');
select teste.como('dir_adm');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'aprovar_entrega') $$, 'diretor de outra área não aprova');
select teste.como('dir_acad');
select teste.ok((public.mover_tarefa(current_setting('teste.resumo')::uuid, 'devolver', p_texto => 'Falta a fonte')).comentario_revisao = 'Falta a fonte',
  'quem criou devolve com comentário');
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'finalizar');
select teste.como('dir_acad');
select teste.ok((public.mover_tarefa(current_setting('teste.resumo')::uuid, 'aprovar_entrega')).concluida_em is not null, 'quem criou aprova');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.resumo')::uuid, 'x', '', null, 'media') $$, 'concluída não se edita');
select teste.como('col_acad1');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.resumo')::uuid, 'reabrir') $$, 'colaborador não reabre');
select teste.ok(
  (select array_agg(acao order by id) from public.quadro_tarefas_historico where tarefa_id = current_setting('teste.resumo')::uuid)
  = array['criar', 'iniciar', 'finalizar', 'devolver', 'finalizar', 'aprovar_entrega'], 'histórico completo e em ordem');
select teste.ok(
  (select comentario from public.quadro_tarefas_historico where tarefa_id = current_setting('teste.resumo')::uuid and acao = 'devolver')
  = 'Falta a fonte', 'histórico guarda o comentário');
select teste.como('dir_acad');
select teste.ok((public.mover_tarefa(current_setting('teste.resumo')::uuid, 'reabrir')).concluida_em is null, 'quem criou reabre');

-- ------------------------------------------------------------
-- Revisão: para si mesmo -> direto para concluído
-- ------------------------------------------------------------
select public.mover_tarefa(teste.tarefa('Minha'), 'iniciar');
select teste.ok((public.mover_tarefa(teste.tarefa('Minha'), 'finalizar')).status = 'concluido', 'tarefa própria vai direto para concluído');

-- ------------------------------------------------------------
-- Revisão: tarefa de colaborador criada para a área -> diretor da área
-- ------------------------------------------------------------
select teste.como('giovanna');
select teste.ok((select count(*) from public.criar_tarefas('Para a área', 'area', 'academico')) = 4,
  'presidente cria direto para a área: um cartão por pessoa, direção inclusa');
select set_config('teste.area_col', teste.tarefa('Para a área', 'col_acad1')::text, false);
select set_config('teste.area_dir', teste.tarefa('Para a área', 'dir_acad')::text, false);
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.area_col')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.area_col')::uuid, 'finalizar');
select teste.como('dir_acad');
select teste.ok((public.mover_tarefa(current_setting('teste.area_col')::uuid, 'aprovar_entrega')).status = 'concluido', 'diretor da área aprova');

-- tarefa de diretor criada para a área -> presidente
select public.mover_tarefa(current_setting('teste.area_dir')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.area_dir')::uuid, 'finalizar');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.area_dir')::uuid, 'aprovar_entrega') $$, 'diretor não aprova a própria');
select teste.como('giovanna');
select teste.ok((public.mover_tarefa(current_setting('teste.area_dir')::uuid, 'aprovar_entrega')).status = 'concluido', 'presidente aprova a do diretor');

-- grupos
select teste.ok((select count(*) from public.criar_tarefas('Diretores', 'diretores')) = 3, 'diretores: um para cada, sem quem criou');
select teste.ok((select count(*) from public.criar_tarefas('Geral', 'todos')) = 8, 'todos: sem quem criou, sem admin puro e sem membro');
select teste.ok((select count(*) from public.criar_tarefas('Pres', 'presidente')) = 1, 'só a presidente');
select teste.como('admin');
select teste.ok((select count(*) from public.criar_tarefas('Admin direto', 'area', 'administrativo', p_pedir_aprovacao => true)) = 2,
  'admin cria sempre direto');
select teste.ok((select area_id is null from public.criar_tarefas('Admin pres', 'presidente')), 'cartão só para a presidente não é de área nenhuma');

-- presidente também diretora, em tarefa de grupo para ela: ninguém revisa a si mesmo
select teste.como('admin');
select public.criar_tarefas('Grupo dir', 'diretores');
select teste.como('giovanna');
select set_config('teste.gio', teste.tarefa('Grupo dir', 'giovanna')::text, false);
select public.mover_tarefa(current_setting('teste.gio')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.gio')::uuid, 'finalizar');
select teste.ok(teste.status(current_setting('teste.gio')::uuid) = 'revisao', 'entrega da presidente também passa por revisão');
select teste.ok((public.mover_tarefa(current_setting('teste.gio')::uuid, 'aprovar_entrega')).status = 'concluido', 'presidente pode aprovar qualquer uma');

-- ------------------------------------------------------------
-- Pedido para outra área
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.pedido', (select id from public.criar_tarefas('Pedido', 'area', 'administrativo'))::text, false);
select teste.ok(teste.status(current_setting('teste.pedido')::uuid) = 'pendente', 'pedido nasce pendente');
select teste.ok(teste.vejo('Pedido') = 1, 'quem pediu acompanha');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_pedido', teste.id('col_adm')) $$, 'quem pediu não aprova');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.pedido')::uuid, 'Pedido', '', null, 'media', teste.id('col_adm')) $$, 'quem pediu não escolhe o responsável');
select teste.ok((public.editar_tarefa(current_setting('teste.pedido')::uuid, 'Pedido', 'detalhe', null, 'alta')).prioridade = 'alta', 'quem pediu edita enquanto pendente');
select teste.como('col_adm');
select teste.ok(teste.vejo('Pedido') = 0, 'colaborador de destino não vê pendente');
select teste.como('dir_tec');
select teste.ok(teste.vejo('Pedido') = 0, 'diretor de fora não vê o pedido');
select teste.como('dir_adm');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_pedido') $$, 'aprovar exige responsável', '22023');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_pedido', teste.id('col_acad1')) $$, 'responsável tem de ser da área', '22023');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'recusar_pedido', p_texto => '  ') $$, 'recusar exige motivo', '22023');
select teste.ok((public.mover_tarefa(current_setting('teste.pedido')::uuid, 'recusar_pedido', p_texto => 'Sem tempo')).status = 'recusada', 'destino recusa');
select teste.como('dir_acad');
select teste.ok((public.mover_tarefa(current_setting('teste.pedido')::uuid, 'reenviar')).motivo_recusa is null, 'quem pediu reenvia');
select teste.como('dir_adm');
select teste.ok((public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_pedido', teste.id('col_adm'))).status = 'a_fazer', 'destino aprova e escolhe quem faz');
select teste.como('dir_acad');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.pedido')::uuid, 'x', '', null, 'media') $$, 'depois de aprovado, quem pediu não edita');
select teste.nega($$ select public.excluir_tarefa(current_setting('teste.pedido')::uuid) $$, 'nem exclui');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'iniciar') $$, 'nem move');
select teste.como('col_adm');
select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'finalizar');
select teste.como('dir_acad');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_entrega') $$, 'pedido para a área: quem revisa é a direção de destino');
select teste.como('dir_adm');
select teste.ok((public.mover_tarefa(current_setting('teste.pedido')::uuid, 'aprovar_entrega')).status = 'concluido', 'direção de destino aprova a entrega');
select teste.como('dir_acad');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.pedido')::uuid, 'reabrir') $$, 'quem pediu não reabre o que outra área concluiu');
select teste.ok(teste.status(current_setting('teste.pedido')::uuid) = 'concluido', 'e a tarefa continua concluída');

-- parâmetro a mais não pula a aprovação
select teste.como('dir_tec');
select teste.ok((select bool_and(status = 'pendente') and count(*) = 1
  from public.criar_tarefas('Atalho', 'area', 'administrativo', teste.id('dir_tec'))),
  'mandar o próprio id num pedido para a área não pula a aprovação');
select public.excluir_tarefa(teste.tarefa('Atalho'));

-- presidente escolhe: pedir aprovação ou criar direto
select teste.como('giovanna');
select teste.ok((select status from public.criar_tarefas('Pres pede', 'pessoa', 'academico', teste.id('col_acad1'), p_pedir_aprovacao => true)) = 'pendente',
  'presidente pode pedir aprovação');
select teste.ok((select status from public.criar_tarefas('Pres direto', 'pessoa', 'academico', teste.id('col_acad1'))) = 'a_fazer',
  'ou criar direto');
select teste.ok((select status from public.criar_tarefas('Na dela', 'pessoa', 'marketing', teste.id('col_mkt'), p_pedir_aprovacao => true)) = 'a_fazer',
  'na própria área é sempre direto');
select teste.como('col_acad1');
select teste.ok(teste.vejo('Pres pede') = 0, 'colaborador não vê o pedido antes de aprovado');
select teste.como('giovanna');
select teste.ok((public.mover_tarefa(teste.tarefa('Pres pede'), 'aprovar_pedido')).responsavel_id = teste.id('col_acad1'), 'presidente aprova pedido');

-- ------------------------------------------------------------
-- Editar, trocar responsável e excluir
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.troca', (select id from public.criar_tarefas('Troca', 'pessoa', 'academico', teste.id('col_acad1')))::text, false);
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.troca')::uuid, 'iniciar');
select public.mover_tarefa(current_setting('teste.troca')::uuid, 'finalizar');
select teste.como('dir_acad');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.troca')::uuid, 'Troca', '', null, 'media', teste.id('col_adm')) $$, 'novo responsável tem de ser da área');
select teste.ok((public.editar_tarefa(current_setting('teste.troca')::uuid, 'Troca', '', '2027-01-10', 'media', teste.id('col_acad2'))).status = 'a_fazer',
  'trocar responsável em revisão volta para A fazer');
select teste.ok((select detalhes ->> 'responsavel_id' from public.quadro_tarefas_historico
  where tarefa_id = current_setting('teste.troca')::uuid and acao = 'editar') = teste.id('col_acad1')::text, 'histórico guarda o valor anterior');
select teste.como('col_acad1');
select teste.ok(teste.vejo('Troca') = 0, 'antigo responsável deixa de ver');
select teste.como('dir_adm');
select teste.nega($$ select public.excluir_tarefa(current_setting('teste.troca')::uuid) $$, 'diretor de fora não exclui');
select teste.como('dir_acad');
select public.excluir_tarefa(current_setting('teste.troca')::uuid);
select teste.ok(teste.vejo('Troca') = 0, 'quem criou, na própria área, exclui');
select teste.como('admin');
select public.excluir_tarefa(teste.tarefa('Pres direto'));
select teste.ok(teste.vejo('Pres direto') = 0, 'admin exclui qualquer uma');

-- ------------------------------------------------------------
-- Admin e presidência podem tudo, em tarefa de qualquer pessoa
-- ------------------------------------------------------------
create function pg_temp.volta_completa(p_quem text) returns void language plpgsql as $$
declare v uuid;
begin
  perform teste.como('dir_acad');
  select id into v from public.criar_tarefas('Poder ' || p_quem, 'pessoa', 'academico', teste.id('col_acad2'));
  perform teste.como(p_quem);
  perform teste.ok((public.mover_tarefa(v, 'iniciar')).status = 'em_andamento', p_quem || ' inicia a de outro');
  perform teste.ok((public.mover_tarefa(v, 'voltar_a_fazer')).status = 'a_fazer', p_quem || ' volta para A fazer');
  perform public.mover_tarefa(v, 'iniciar');
  perform teste.ok((public.mover_tarefa(v, 'finalizar')).status = 'revisao', p_quem || ' envia para revisão');
  perform teste.ok((public.mover_tarefa(v, 'devolver', p_texto => 'ajuste')).status = 'em_andamento', p_quem || ' devolve');
  perform public.mover_tarefa(v, 'finalizar');
  perform teste.ok((public.mover_tarefa(v, 'aprovar_entrega')).status = 'concluido', p_quem || ' aprova revisão alheia');
  perform teste.ok((public.editar_tarefa(v, 'Poder ' || p_quem, 'corrigida', null, 'baixa')).status = 'concluido', p_quem || ' edita concluída');
  perform teste.ok((public.mover_tarefa(v, 'reabrir')).status = 'em_andamento', p_quem || ' reabre');

  perform teste.como('dir_acad');
  select id into v from public.criar_tarefas('Poder pedido ' || p_quem, 'area', 'administrativo');
  perform teste.como(p_quem);
  perform teste.ok((public.mover_tarefa(v, 'recusar_pedido', p_texto => 'agora não')).status = 'recusada', p_quem || ' recusa pedido');
  perform teste.ok((public.mover_tarefa(v, 'reenviar')).status = 'pendente', p_quem || ' reenvia');
  perform teste.ok((public.mover_tarefa(v, 'aprovar_pedido', teste.id('col_adm'))).status = 'a_fazer', p_quem || ' aprova pedido');
end $$;
select pg_temp.volta_completa('admin');
select pg_temp.volta_completa('giovanna');

-- ------------------------------------------------------------
-- Arquivar e restaurar (mesma permissão de excluir)
-- ------------------------------------------------------------
select teste.como('dir_acad');
select set_config('teste.arq', (select id from public.criar_tarefas('Arquivo', 'pessoa', 'academico', teste.id('col_acad1')))::text, false);
select teste.como('col_acad1');
select public.mover_tarefa(current_setting('teste.arq')::uuid, 'iniciar');
select teste.nega($$ select public.arquivar_tarefa(current_setting('teste.arq')::uuid) $$, 'colaborador não arquiva');
select teste.nega($$ update public.quadro_tarefas set arquivada_em = now() $$, 'nem direto na tabela');
select teste.como('dir_adm');
select teste.nega($$ select public.arquivar_tarefa(current_setting('teste.arq')::uuid) $$, 'diretor de fora não arquiva');
select teste.como('dir_acad');
select teste.nega($$ select public.restaurar_tarefa(current_setting('teste.arq')::uuid) $$, 'não restaura o que não está arquivado', '22023');
select teste.ok((public.arquivar_tarefa(current_setting('teste.arq')::uuid)).arquivada_por = teste.id('dir_acad'), 'quem criou arquiva');
select teste.nega($$ select public.arquivar_tarefa(current_setting('teste.arq')::uuid) $$, 'não arquiva duas vezes', '22023');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.arq')::uuid, 'x', '', null, 'media') $$, 'arquivada não se edita', '22023');
select teste.como('col_acad1');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.arq')::uuid, 'finalizar') $$, 'arquivada não anda');
select teste.nega($$ select public.restaurar_tarefa(current_setting('teste.arq')::uuid) $$, 'colaborador não restaura');
select teste.como('giovanna');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.arq')::uuid, 'voltar_a_fazer') $$, 'nem a presidência move arquivada');
select teste.como('dir_acad');
select teste.ok((public.restaurar_tarefa(current_setting('teste.arq')::uuid)).status = 'em_andamento', 'restaura na mesma coluna');
select teste.ok((select array_agg(acao order by id) from public.quadro_tarefas_historico
  where tarefa_id = current_setting('teste.arq')::uuid) = array['criar', 'iniciar', 'arquivar', 'restaurar'], 'histórico preservado');
select teste.como('admin');
select public.arquivar_tarefa(current_setting('teste.arq')::uuid);
select public.excluir_tarefa(current_setting('teste.arq')::uuid);
select teste.ok(teste.vejo('Arquivo') = 0, 'arquivada também pode ser excluída');

-- quem pediu arquiva o pedido pendente, mas não o que já foi aprovado
select teste.como('dir_acad');
select set_config('teste.ped2', (select id from public.criar_tarefas('Pedido arquivo', 'area', 'administrativo'))::text, false);
select teste.ok((public.arquivar_tarefa(current_setting('teste.ped2')::uuid)).arquivada_em is not null, 'quem pediu arquiva pendente');
select public.restaurar_tarefa(current_setting('teste.ped2')::uuid);
select teste.nega($$ select public.arquivar_tarefa(current_setting('teste.pedido')::uuid) $$, 'quem pediu não arquiva depois de aprovado');

-- ------------------------------------------------------------
-- Tarefa da presidência: nenhuma direção vê nem mexe, tenha ela área ou não
-- ------------------------------------------------------------
reset role;
delete from public.pessoas_cargos where pessoa_id = teste.id('giovanna') and cargo = 'diretor';
set role authenticated;
select teste.como('admin');
select set_config('teste.so_pres', (select id from public.criar_tarefas('So pres', 'presidente'))::text, false);
select set_config('teste.pres_todos', (select id from public.criar_tarefas('Geral sem area', 'todos')
  where responsavel_id = teste.id('giovanna'))::text, false);
select teste.ok((select bool_and(area_id is null) from public.quadro_tarefas
  where id in (current_setting('teste.so_pres')::uuid, current_setting('teste.pres_todos')::uuid)),
  'presidente sem área: nada cai em Tecnologia');
select teste.como('dir_tec');
select teste.ok(teste.vejo('So pres') = 0, 'direção de Tecnologia não vê');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.so_pres')::uuid, 'iniciar') $$, 'nem move');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.so_pres')::uuid, 'x', '', null, 'media') $$, 'nem edita');
select teste.nega($$ select public.arquivar_tarefa(current_setting('teste.so_pres')::uuid) $$, 'nem arquiva');
select teste.nega($$ select public.excluir_tarefa(current_setting('teste.so_pres')::uuid) $$, 'nem exclui');
select teste.como('admin');
select teste.nega($$ select public.editar_tarefa(current_setting('teste.so_pres')::uuid, 'So pres', '', null, 'media', teste.id('dir_tec')) $$,
  'tarefa da presidência só passa para outra presidente');
select teste.ok((public.editar_tarefa(current_setting('teste.so_pres')::uuid, 'So pres', 'ok', null, 'alta')).prioridade = 'alta', 'admin edita');
select teste.como('giovanna');
select public.mover_tarefa(current_setting('teste.so_pres')::uuid, 'iniciar');
select teste.ok((public.mover_tarefa(current_setting('teste.so_pres')::uuid, 'finalizar')).status = 'revisao', 'presidente faz a dela');
select teste.como('admin');
select teste.ok((public.mover_tarefa(current_setting('teste.so_pres')::uuid, 'aprovar_entrega')).status = 'concluido', 'quem criou aprova');
reset role;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('giovanna'), 'diretor', 'marketing');
set role authenticated;

-- ------------------------------------------------------------
-- Duas áreas, perda de cargo e conta removida
-- ------------------------------------------------------------
select teste.como('giovanna');
select public.criar_tarefas('Dupla mkt', 'pessoa', 'marketing', teste.id('dupla'));
select teste.como('dir_acad');
select public.criar_tarefas('Dupla acad', 'pessoa', 'academico', teste.id('dupla'));
select teste.como('dupla');
select teste.ok(teste.vejo('Dupla mkt') = 1 and teste.vejo('Dupla acad') = 1, 'quem está em duas áreas vê as duas');

-- quem perde todos os cargos deixa de ver o quadro
reset role;
delete from public.pessoas_cargos where pessoa_id = teste.id('dupla');
set role authenticated;
select teste.como('dupla');
select teste.ok((select count(*) from public.quadro_tarefas) = 0, 'sem cargo, vira membro: não vê mais');
select teste.nega($$ select public.mover_tarefa(gen_random_uuid(), 'iniciar') $$, 'tarefa inexistente');

-- quem criou perdeu o cargo: a entrega não fica sem revisor nem pula a revisão
select teste.como('dir_tec');
select set_config('teste.orfa', (select id from public.criar_tarefas('Orfa', 'area', 'administrativo'))::text, false);
select teste.como('dir_adm');
select public.mover_tarefa(current_setting('teste.orfa')::uuid, 'aprovar_pedido', teste.id('col_adm'));
reset role;
update public.quadro_tarefas set criada_para = 'pessoa' where id = current_setting('teste.orfa')::uuid;
delete from public.pessoas_cargos where pessoa_id = teste.id('dir_tec');
set role authenticated;
select teste.como('col_adm');
select public.mover_tarefa(current_setting('teste.orfa')::uuid, 'iniciar');
select teste.ok((public.mover_tarefa(current_setting('teste.orfa')::uuid, 'finalizar')).status = 'revisao', 'sem o criador, ainda passa por revisão');
select teste.nega($$ select public.mover_tarefa(current_setting('teste.orfa')::uuid, 'aprovar_entrega') $$, 'e o responsável não aprova');
select teste.como('dir_adm');
select teste.ok((public.mover_tarefa(current_setting('teste.orfa')::uuid, 'aprovar_entrega')).status = 'concluido', 'a direção da área assume a revisão');

-- remover uma conta (como o painel atual faz) continua funcionando
reset role;
delete from auth.users where id = teste.id('col_acad1');
delete from auth.users where id = teste.id('dir_acad');
select teste.ok(not exists (select 1 from public.pessoas_cargos where pessoa_id in (teste.id('col_acad1'), teste.id('dir_acad'))),
  'cargos saem junto com a conta');
select teste.ok((select responsavel_id is null and criador_id is null from public.quadro_tarefas where id = current_setting('teste.resumo')::uuid),
  'a tarefa fica, sem responsável e sem criador');
