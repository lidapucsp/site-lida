-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- REU-01: reuniões internas. Inclui o que deve ser negado.

create schema teste;
create table teste.pessoas (apelido text primary key, id uuid not null default gen_random_uuid());
create sequence teste.passou;
grant usage on schema teste to anon, authenticated;
grant select on teste.pessoas to anon, authenticated;
grant usage on sequence teste.passou to anon, authenticated;

create function teste.id(p text) returns uuid language sql stable as
  $$ select id from teste.pessoas where apelido = p $$;
create function teste.como(p text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', teste.id(p)::text, false)::text $$;

create function teste.ok(p_condicao boolean, p_nome text) returns void language plpgsql as $$
begin
  if p_condicao is not true then raise exception 'FALHOU: %', p_nome; end if;
  perform nextval('teste.passou');
end $$;

-- o comando tem de falhar com o código esperado (42501 = sem permissão, 42P01 = nem enxerga)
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


create function teste.linhas(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql; get diagnostics n = row_count; return n;
end $$;
create function teste.pq(p_sql text) returns integer language plpgsql as $$
begin return teste.linhas(p_sql);
exception when insufficient_privilege then return 0; end $$;

insert into teste.pessoas (apelido) values
  ('admin'), ('giovanna'), ('dir_mkt'), ('dir_acad'), ('col_acad'), ('col_mkt'), ('dupla'),
  ('membro'), ('admin_painel'), ('colab_dir_outra');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('admin', 'admin', null), ('giovanna', 'presidente', null),
  ('dir_mkt', 'diretor', 'marketing'), ('dir_acad', 'diretor', 'academico'),
  ('col_acad', 'colaborador', 'academico'), ('col_mkt', 'colaborador', 'marketing'),
  ('dupla', 'colaborador', 'academico'), ('dupla', 'diretor', 'tecnologia')
) v(a, c, ar);

-- Partida (como dono): uma aberta, uma restrita
insert into public.reunioes_internas (data, titulo, ata, restrita) values
  ('2026-12-01', 'Aberta', 'ata aberta', false),
  ('2026-12-02', 'Restrita', 'ata restrita', true);

-- ------------------------------------------------------------ Visitante
set role anon;
select teste.nega($$ select count(*) from public.reunioes_internas $$, 'visitante não lê reuniões');
select teste.nega($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-03', 'x') $$, 'visitante não cria');
select teste.nega($$ update public.reunioes_internas set titulo = 'x' $$, 'visitante não altera');
select teste.nega($$ delete from public.reunioes_internas $$, 'visitante não apaga');
select teste.nega($$ select lida_interno.reunioes_ve() $$, 'visitante não executa a função');
reset role;
set role authenticated;

-- ------------------------------------------------------------ Membro sem cargo
select teste.como('membro');
select teste.ok((select count(*) from public.reunioes_internas) = 0, 'membro sem cargo não vê nenhuma reunião');
select teste.ok(teste.pq($$ update public.reunioes_internas set titulo = 'x' $$) = 0, 'membro não altera');
select teste.ok(teste.pq($$ delete from public.reunioes_internas $$) = 0, 'membro não apaga');
select teste.nega($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-03', 'x') $$, 'membro não cria');

-- ------------------------------------------------------------ Colaborador
select teste.como('col_acad');
select teste.ok((select count(*) from public.reunioes_internas) = 1
  and (select titulo from public.reunioes_internas) = 'Aberta', 'colaborador vê só a aberta');
select teste.ok((select count(*) from public.reunioes_internas where restrita) = 0, 'colaborador não vê a restrita');
select teste.nega($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-03', 'x') $$, 'colaborador não cria');
select teste.ok(teste.pq($$ update public.reunioes_internas set ata = 'x' $$) = 0, 'colaborador não edita');
select teste.ok(teste.pq($$ update public.reunioes_internas set arquivada_em = now() $$) = 0, 'colaborador não arquiva');
select teste.ok(teste.pq($$ delete from public.reunioes_internas $$) = 0, 'colaborador não apaga');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where restrita $$) = 0, 'colaborador não apaga a restrita');
-- diretoria de outra área, sendo também colaborador, conta como diretor
select teste.como('col_mkt');
select teste.ok((select count(*) from public.reunioes_internas) = 1, 'colaborador de outra área também só vê a aberta');

-- ------------------------------------------------------------ Diretor (qualquer área)
select teste.como('dir_mkt');
select teste.ok((select count(*) from public.reunioes_internas) = 2, 'diretor vê as duas');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo, criado_por) values ('2026-12-10', 'Do diretor', teste.id('admin')) $$) = 1, 'diretor cria');
select teste.ok((select criado_por from public.reunioes_internas where titulo = 'Do diretor') = teste.id('dir_mkt'), 'criado_por vem do banco, não do navegador');
select teste.ok(teste.pq($$ update public.reunioes_internas set ata = 'editada', restrita = true where titulo = 'Do diretor' $$) = 1, 'diretor edita e restringe');
select teste.ok(teste.pq($$ update public.reunioes_internas set criado_por = teste.id('admin') where titulo = 'Do diretor' $$) = 1
  and (select criado_por from public.reunioes_internas where titulo = 'Do diretor') = teste.id('dir_mkt'), 'diretor não troca o autor');
select teste.ok(teste.pq($$ update public.reunioes_internas set arquivada_em = now() where titulo = 'Do diretor' $$) = 1, 'diretor arquiva');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where titulo = 'Do diretor' $$) = 0, 'diretor NÃO apaga de vez');
select teste.ok(teste.pq($$ delete from public.reunioes_internas $$) = 0, 'diretor não apaga nenhuma');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'x', '{"a":1}') $$, 'anexos precisam ser lista', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-11', '   ') $$, 'título em branco não vale', '23514');

select teste.nega($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'x', '[{"titulo":"a","url":"javascript:alert(1)"}]') $$, 'anexo com javascript: é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'x', '[{"titulo":"a"}]') $$, 'anexo sem url é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'x', '["https://a.com"]') $$, 'anexo que não é objeto é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'x', '[{"url":5}]') $$, 'url que não é texto é recusada', '23514');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo, anexos) values ('2026-12-11', 'Com anexos', '[{"titulo":"Ata","url":"https://drive.google.com/x"},{"url":"http://a.com"}]') $$) = 1, 'anexos https e http são aceitos');
select teste.nega($$ select lida_interno.eh_diretor_de_alguma_area(teste.id('admin')) $$, 'ninguém logado executa a função de apoio (não espia quem é diretor)');

-- diretor de outra área (Acadêmico): mesmo poder
select teste.como('dir_acad');
select teste.ok((select count(*) from public.reunioes_internas) = 4, 'diretor de outra área vê tudo');
select teste.ok(teste.pq($$ update public.reunioes_internas set ata = 'ok' where titulo = 'Restrita' $$) = 1, 'diretor de outra área edita a restrita');
-- quem é colaborador de uma área e diretor de outra
select teste.como('dupla');
select teste.ok((select count(*) from public.reunioes_internas) = 4, 'colaborador que dirige outra área vê tudo');

-- ------------------------------------------------------------ Presidente, admin, admin do painel
select teste.como('giovanna');
select teste.ok((select count(*) from public.reunioes_internas) = 4, 'presidente vê tudo');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-12', 'Da presidente') $$) = 1, 'presidente cria');
select teste.ok(teste.pq($$ update public.reunioes_internas set ata = 'p' where titulo = 'Da presidente' $$) = 1, 'presidente edita');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where titulo = 'Da presidente' $$) = 1, 'presidente apaga de vez');
select teste.como('admin');
select teste.ok((select count(*) from public.reunioes_internas) = 4, 'admin vê tudo');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-13', 'Do admin') $$) = 1, 'admin cria');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where titulo = 'Do admin' $$) = 1, 'admin apaga de vez');
select teste.como('admin_painel');
select teste.ok((select count(*) from public.reunioes_internas) = 4, 'admin do painel (sem cargo) vê tudo');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo) values ('2026-12-14', 'Do painel') $$) = 1, 'admin do painel cria');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where titulo = 'Do painel' $$) = 1, 'admin do painel apaga de vez');

-- ------------------------------------------------------------ Quem apaga: o que sobrou
select teste.como('giovanna');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where restrita $$) = 2, 'presidente apaga as restritas');
reset role;
select teste.ok((select count(*) from public.reunioes_internas) = 2, 'sobraram a aberta e a com anexos (as restritas foram apagadas)');

-- ============================================================ REU-02: participantes e encaminhamentos
set role anon;
select teste.nega($$ select * from public.pessoas_para_reunioes() $$, 'visitante não lista pessoas');
reset role;
set role authenticated;

select teste.como('membro');
select teste.ok((select count(*) from public.pessoas_para_reunioes()) = 0, 'sem cargo: a lista de pessoas vem vazia');
select teste.como('col_acad');
select teste.ok((select count(*) from public.pessoas_para_reunioes()) = (select count(*) from public.profiles), 'colaborador lista as pessoas');
select teste.ok((select count(*) from public.pessoas_para_reunioes() where nome = 'dir_mkt') >= 1, 'a lista traz o nome');
select teste.ok((select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'profiles') > 0
  and (select count(*) from jsonb_object_keys(to_jsonb((select p from public.pessoas_para_reunioes() p limit 1)))) = 2, 'a lista traz só id e nome');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, participantes_ids) values ('2026-12-20', 'x', array[teste.id('membro')]) $$, 'colaborador não grava participantes');
select teste.ok(teste.pq($$ update public.reunioes_internas set encaminhamentos_lista = '[{"quem_id":null,"quem_nome":"Ana","o_que":"x","ate_quando":null}]' $$) = 0, 'colaborador não grava encaminhamentos');
select teste.como('admin_painel');
select teste.ok((select count(*) from public.pessoas_para_reunioes()) > 0, 'admin do painel sem cargo lista as pessoas');

select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ insert into public.reunioes_internas (data, titulo, participantes_ids, encaminhamentos_lista) values ('2026-12-20', 'Com pessoas', array[teste.id('col_acad'), teste.id('dir_acad')],
  '[{"quem_id":null,"quem_nome":"Fulano externo","o_que":"Enviar o ofício","ate_quando":"2026-12-30"},
    {"quem_id":"11111111-1111-1111-1111-111111111111","quem_nome":"","o_que":"Reservar sala","ate_quando":null}]') $$) = 1, 'diretor grava participantes por id e encaminhamentos estruturados');
select teste.ok(teste.pq($$ update public.reunioes_internas set encaminhamentos = 'texto antigo' where titulo = 'Com pessoas' $$) = 1, 'o texto antigo continua gravável');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '{"a":1}') $$, 'encaminhamentos precisam ser lista', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '["texto solto"]') $$, 'linha de encaminhamento precisa ser objeto', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":null,"quem_nome":"Ana","o_que":"","ate_quando":null}]') $$, 'encaminhamento sem o que fazer é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":null,"quem_nome":"","o_que":"x","ate_quando":null}]') $$, 'encaminhamento sem responsável é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":null,"quem_nome":"Ana","o_que":"x","ate_quando":"amanhã"}]') $$, 'prazo que não é data é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":"não-é-uuid","quem_nome":"","o_que":"x","ate_quando":null}]') $$, 'responsável com id inválido é recusado', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":null,"o_que":"x","ate_quando":null}]') $$, 'linha sem os 4 campos é recusada', '23514');
select teste.nega($$ insert into public.reunioes_internas (data, titulo, encaminhamentos_lista) values ('2026-12-21', 'x', '[{"quem_id":null,"quem_nome":"Ana","o_que":5,"ate_quando":null}]') $$, 'o que fazer que não é texto é recusado', '23514');
select teste.como('giovanna');
select teste.ok(teste.pq($$ delete from public.reunioes_internas where titulo = 'Com pessoas' $$) = 1, 'presidente apaga a reunião com pessoas');
reset role;
