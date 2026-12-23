-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- PRES-01: quem vê e quem marca a presença. Inclui o que deve ser negado.
\set QUIET on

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
-- quantas linhas o comando mexeu; recusa do RLS (ou de coluna) vira -1
create function teste.linhas(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql; get diagnostics n = row_count; return n;
exception when insufficient_privilege then return -1;
end $$;
-- id do encontro e do aprovado pelo texto
create function teste.enc(p text) returns uuid language sql stable as
  $$ select id from public.calendario where titulo = p $$ security definer;
create function teste.apr(p text) returns uuid language sql stable as
  $$ select id from public.processo_seletivo_aprovados where nome = p $$ security definer;
grant execute on function teste.enc(text), teste.apr(text), teste.linhas(text), teste.ok(boolean, text),
  teste.nega(text, text, text), teste.como(text), teste.id(text) to anon, authenticated;

insert into teste.pessoas (apelido) values
  ('admin'), ('giovanna'), ('dir_acad'), ('col_acad'), ('dir_adm'), ('col_adm'), ('dir_mkt'), ('col_mkt'),
  ('dir_tec'), ('col_parc'), ('membro'), ('admin_painel');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('admin', 'admin', null), ('giovanna', 'presidente', null),
  ('dir_acad', 'diretor', 'academico'), ('col_acad', 'colaborador', 'academico'),
  ('dir_adm', 'diretor', 'administrativo'), ('col_adm', 'colaborador', 'administrativo'),
  ('dir_mkt', 'diretor', 'marketing'), ('col_mkt', 'colaborador', 'marketing'),
  ('dir_tec', 'diretor', 'tecnologia'), ('col_parc', 'colaborador', 'parcerias')
) v(a, c, ar);

-- Dados de partida (como dono; limpa o que os outros testes deixaram): uma turma, dois aprovados, dois encontros
delete from public.processos_seletivos;
delete from public.calendario;
insert into public.processos_seletivos (titulo, periodo, exibir_site) values ('Turma 2026.2', '2026.2', false);
create table teste.turma as select id from public.processos_seletivos;
grant select on teste.turma to authenticated;
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, n, o from public.processos_seletivos, (values ('Ana Teste', 1), ('Bia Teste', 2)) v(n, o);
insert into public.calendario (titulo, data, categoria) values ('Aula 1', '2026-08-01', 'aula'), ('Oficina 1', '2026-08-08', 'oficina');
insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Aula 1'));
grant select on all tables in schema public to authenticated;

-- ------------------------------------------------------------
-- Visitante: nada
-- ------------------------------------------------------------
set role anon;
select teste.nega($$ select count(*) from public.presencas $$, 'visitante não lê presenças');
select teste.nega($$ select count(*) from public.presenca_termos $$, 'visitante não lê termos');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'visitante não marca');
select teste.nega($$ delete from public.presencas $$, 'visitante não desmarca');
select teste.nega($$ select * from public.presenca_turmas() $$, 'visitante não lista turmas');
select teste.nega($$ select * from public.presenca_alunos(null) $$, 'visitante não lista alunos');
select teste.nega($$ select lida_interno.pode_marcar_presenca() $$, 'visitante não executa a função');
reset role;
set role authenticated;

-- ------------------------------------------------------------
-- Logado sem cargo: não vê nem marca
-- ------------------------------------------------------------
select teste.como('membro');
select teste.ok((select count(*) from public.presencas) = 0, 'membro sem cargo não vê presenças');
select teste.ok((select count(*) from public.presenca_termos) = 0, 'membro sem cargo não vê termos');
select teste.nega($$ select * from public.presenca_turmas() $$, 'membro sem cargo não lista turmas');
select teste.nega($$ select * from public.presenca_alunos((select id from teste.turma)) $$, 'membro sem cargo não lista alunos');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'membro sem cargo não marca');
select teste.ok(teste.linhas($$ delete from public.presencas $$) = 0, 'membro sem cargo não desmarca (nenhuma linha atingida)');
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), true) $$, 'membro sem cargo não marca termo');

-- ------------------------------------------------------------
-- Cargos que só veem: Marketing, Tecnologia, Parcerias
-- ------------------------------------------------------------
select teste.como('dir_mkt');
select teste.ok((select count(*) from public.presencas) = 1, 'diretor de marketing vê as presenças');
select teste.ok((select count(*) from public.presenca_turmas()) = 1, 'diretor de marketing lista a turma');
select teste.ok((select count(*) from public.presenca_alunos((select id from teste.turma))) = 2, 'diretor de marketing lista os alunos');
select teste.ok((select nome from public.presenca_alunos((select id from teste.turma)) order by nome limit 1) = 'Ana Teste', 'a lista traz o nome');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'diretor de marketing não marca');
select teste.ok(teste.linhas($$ delete from public.presencas $$) = 0, 'diretor de marketing não desmarca');
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), true) $$, 'diretor de marketing não marca termo');
select teste.como('col_mkt');
select teste.ok((select count(*) from public.presencas) = 1, 'colaborador de marketing vê');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'colaborador de marketing não marca');
select teste.como('dir_tec');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'diretor de tecnologia não marca');
select teste.ok((select count(*) from public.presencas) = 1, 'diretor de tecnologia vê');
select teste.como('col_parc');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'colaborador de parcerias não marca');
select teste.ok(teste.linhas($$ delete from public.presencas $$) = 0, 'colaborador de parcerias não desmarca');

-- ------------------------------------------------------------
-- Quem marca: marcar, não duplicar, trazer o carimbo certo, desmarcar
-- ------------------------------------------------------------
select teste.como('col_acad');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$) = 1, 'colaborador do acadêmico marca');
select teste.ok((select marcado_por = teste.id('col_acad') and marcado_em > now() - interval '1 minute'
                 from public.presencas where aprovado_id = teste.apr('Ana Teste')), 'registra quem marcou e quando');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$, 'não marca duas vezes a mesma presença', '23505');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id, marcado_por) values (teste.apr('Ana Teste'), teste.enc('Oficina 1'), teste.id('admin')) $$, 'não escolhe em nome de quem marca');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id, marcado_em) values (teste.apr('Ana Teste'), teste.enc('Oficina 1'), '2020-01-01') $$, 'não escolhe a data da marcação');
select teste.nega($$ update public.presencas set marcado_por = null $$, 'ninguém altera o carimbo');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (gen_random_uuid(), teste.enc('Aula 1')) $$, 'não marca aprovado que não existe', '23503');
select teste.ok(teste.linhas($$ delete from public.presencas where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'colaborador do acadêmico desmarca');
select teste.como('giovanna');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Oficina 1')) $$) = 1, 'presidente marca');
select teste.ok((select marcado_por from public.presencas where aprovado_id = teste.apr('Ana Teste')) = teste.id('giovanna'), 'carimbo da presidente');
select teste.como('dir_adm');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$) = 1, 'diretor do administrativo marca');
select teste.como('col_adm');
select teste.ok(teste.linhas($$ delete from public.presencas where aprovado_id = teste.apr('Ana Teste') and calendario_id = teste.enc('Aula 1') $$) = 1, 'colaborador do administrativo desmarca');
select teste.como('dir_acad');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Ana Teste'), teste.enc('Aula 1')) $$) = 1, 'diretor do acadêmico marca');
select teste.como('admin');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Oficina 1')) $$) = 1, 'admin (cargo) marca');
select teste.como('admin_painel');
select teste.ok(teste.linhas($$ delete from public.presencas where aprovado_id = teste.apr('Bia Teste') and calendario_id = teste.enc('Oficina 1') $$) = 1, 'admin do painel (is_admin, sem cargo) desmarca');
select teste.ok((select count(*) from public.presenca_turmas()) = 1, 'admin do painel vê a turma');

-- ------------------------------------------------------------
-- Termo assinado
-- ------------------------------------------------------------
select teste.como('col_adm');
select teste.ok(teste.linhas($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), true)
  on conflict (aprovado_id) do update set assinado = excluded.assinado $$) = 1, 'colaborador do administrativo marca o termo');
select teste.ok((select termo_assinado from public.presenca_alunos((select id from teste.turma)) where nome = 'Ana Teste'), 'a lista mostra o termo assinado');
select teste.ok(teste.linhas($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), false)
  on conflict (aprovado_id) do update set assinado = excluded.assinado $$) = 1, 'desmarca o termo (upsert)');
select teste.ok((select marcado_por from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')) = teste.id('col_adm'), 'termo registra quem marcou');
select teste.nega($$ update public.presenca_termos set marcado_por = null $$, 'ninguém altera o carimbo do termo');
select teste.nega($$ delete from public.presenca_termos $$, 'ninguém apaga termo');
select teste.como('col_mkt');
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Bia Teste'), true) $$, 'marketing não marca termo');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = true $$) = 0, 'marketing não altera termo');

-- ------------------------------------------------------------
-- Nada de dado pessoal nas tabelas novas, e as antigas não ganharam acesso
-- ------------------------------------------------------------
select teste.como('dir_acad');
select teste.ok((select count(*) from public.processo_seletivo_aprovados) = 0, 'a leitura da lista não abriu a tabela dos aprovados ao acadêmico');
reset role;
