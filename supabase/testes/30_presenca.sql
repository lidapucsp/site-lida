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
insert into public.processos_seletivos (titulo, periodo, exibir_site) values ('Turma 2026.2', '2026.2', true), ('Turma oculta', '2026.2', false);
create table teste.turma as select id from public.processos_seletivos where titulo = 'Turma 2026.2';
create table teste.turma_oculta as select id from public.processos_seletivos where titulo = 'Turma oculta';
grant select on teste.turma_oculta to authenticated;
grant select on teste.turma to authenticated;
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, n, o from public.processos_seletivos, (values ('Ana Teste', 1), ('Bia Teste', 2)) v(n, o) where titulo = 'Turma 2026.2';
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, 'Carla Oculta', 1 from public.processos_seletivos where titulo = 'Turma oculta';
insert into public.calendario (titulo, data, categoria, tipo) values
  ('Aula 1', '2026-08-01', 'aula', 'Reunião'), ('Oficina 1', '2026-08-08', 'oficina', 'Reunião');
insert into public.calendario (titulo, data, categoria, tipo, ativo) values
  ('Evento 1', '2026-08-15', 'evento', 'Evento', true), ('Aula inativa', '2026-08-22', 'aula', 'Reunião', false),
  ('Aula 2027', '2027-02-01', 'aula', 'Reunião', true), ('Aula do primeiro semestre', '2026-03-01', 'aula', 'Reunião', true);
insert into public.calendario (titulo, data, categoria, tipo) values ('Reunião sem categoria', '2026-09-01', null, 'Reunião');
insert into public.calendario (titulo, data, categoria, tipo) values ('Prazo sem categoria', '2026-09-02', null, 'Prazo');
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
select teste.ok((select count(*) from public.presenca_turmas()) = 2, 'admin do painel vê a turma');

-- ------------------------------------------------------------
-- Termo assinado
-- ------------------------------------------------------------
select teste.como('col_adm');
select teste.ok(teste.linhas($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), true) $$) = 1, 'colaborador do administrativo marca o termo (insert)');
-- a instrução exata que o upsert do PostgREST gera pede UPDATE da chave, que não é liberado: o site NÃO usa upsert
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Ana Teste'), false)
  on conflict (aprovado_id) do update set aprovado_id = excluded.aprovado_id, assinado = excluded.assinado $$, 'upsert do PostgREST é negado (por isso o site separa insert e update)');
select teste.nega($$ update public.presenca_termos set aprovado_id = teste.apr('Bia Teste') $$, 'ninguém troca a chave do termo');
select teste.ok((select termo_assinado from public.presenca_alunos((select id from teste.turma)) where nome = 'Ana Teste'), 'a lista mostra o termo assinado');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = false where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'desmarca o termo (update, como o site faz)');
select teste.ok((select not assinado from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')), 'termo ficou desmarcado');
select teste.ok((select marcado_por from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')) = teste.id('col_adm'), 'termo registra quem marcou');
select teste.nega($$ update public.presenca_termos set marcado_por = null $$, 'ninguém altera o carimbo do termo');
select teste.nega($$ delete from public.presenca_termos $$, 'ninguém apaga termo');
-- link do documento: só http(s); quem marca edita; quem só vê não
select teste.ok(teste.linhas($$ update public.presenca_termos set link_termo = 'https://drive.google.com/file/d/abc/view' where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'quem marca grava o link do termo');
select teste.ok((select link_termo from public.presenca_alunos((select id from teste.turma)) where nome = 'Ana Teste') = 'https://drive.google.com/file/d/abc/view', 'a lista devolve o link');
select teste.ok(teste.linhas($$ update public.presenca_termos set link_termo = null where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'apaga o link (vazio)');
select teste.nega($$ update public.presenca_termos set link_termo = 'javascript:alert(1)' where aprovado_id = teste.apr('Ana Teste') $$, 'link javascript: é recusado', '23514');
select teste.nega($$ update public.presenca_termos set link_termo = 'ftp://x.com/a' where aprovado_id = teste.apr('Ana Teste') $$, 'link ftp é recusado', '23514');
select teste.nega($$ update public.presenca_termos set link_termo = 'https://x.com/a b' where aprovado_id = teste.apr('Ana Teste') $$, 'link com espaço é recusado', '23514');
select teste.nega($$ update public.presenca_termos set link_termo = 'data:text/html,<script>' where aprovado_id = teste.apr('Ana Teste') $$, 'link data: é recusado', '23514');
select teste.nega($$ update public.presenca_termos set link_termo = 'https://x.com/' || repeat('a', 500) where aprovado_id = teste.apr('Ana Teste') $$, 'link enorme é recusado', '23514');
select teste.ok(teste.linhas($$ insert into public.presenca_termos (aprovado_id, assinado, link_termo) values (teste.apr('Bia Teste'), true, 'https://exemplo.org/doc') $$) = 1, 'insere termo já com link');
select teste.como('col_mkt');
select teste.ok(teste.linhas($$ update public.presenca_termos set link_termo = 'https://x.com/z' $$) = 0, 'marketing não altera link (nenhuma linha)');
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Bia Teste'), true) $$, 'marketing não marca termo');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = true $$) = 0, 'marketing não altera termo');

-- ------------------------------------------------------------
-- Turma não publicada e encontros que não valem
-- ------------------------------------------------------------
select teste.como('col_acad');
select teste.ok((select count(*) from public.presenca_turmas()) = 1, 'colaborador não vê a turma não publicada na lista');
select teste.ok((select count(*) from public.presenca_alunos((select id from teste.turma_oculta))) = 0, 'colaborador não vê os nomes da turma não publicada');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Carla Oculta'), teste.enc('Aula 1')) $$, 'colaborador não marca aluno de turma não publicada', '22023');
select teste.nega($$ insert into public.presenca_termos (aprovado_id, assinado) values (teste.apr('Carla Oculta'), true) $$, 'colaborador não marca termo de turma não publicada', '22023');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Evento 1')) $$, 'não marca presença em evento', '22023');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Aula inativa')) $$, 'não marca presença em encontro inativo', '22023');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Aula 2027')) $$, 'não marca presença em outro ano', '22023');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Aula do primeiro semestre')) $$, 'não marca presença em outro semestre', '22023');
select teste.nega($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Prazo sem categoria')) $$, 'sem categoria, prazo não conta como aula', '22023');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Bia Teste'), teste.enc('Reunião sem categoria')) $$) = 1, 'sem categoria, reunião conta como aula');
select teste.como('giovanna');
select teste.ok((select count(*) from public.presenca_turmas()) = 2, 'presidente vê também a turma não publicada');
select teste.ok((select count(*) from public.presenca_alunos((select id from teste.turma_oculta))) = 1, 'presidente vê os nomes da turma não publicada');
select teste.ok(teste.linhas($$ insert into public.presencas (aprovado_id, calendario_id) values (teste.apr('Carla Oculta'), teste.enc('Aula 1')) $$) = 1, 'presidente marca em turma não publicada');
select teste.como('admin');
select teste.ok((select count(*) from public.presenca_turmas()) = 2, 'admin vê as duas turmas');
select teste.como('admin_painel');
select teste.ok((select count(*) from public.presenca_turmas()) = 2, 'is_admin vê as duas turmas');
select teste.como('dir_mkt');
select teste.ok((select count(*) from public.presenca_turmas()) = 1, 'diretor de marketing não vê a turma não publicada');

-- ------------------------------------------------------------
-- Nada de dado pessoal nas tabelas novas, e as antigas não ganharam acesso
-- ------------------------------------------------------------
select teste.como('dir_acad');
select teste.ok((select count(*) from public.processo_seletivo_aprovados where nome = 'Carla Oculta') = 0, 'a leitura da lista não abriu a tabela dos aprovados ao acadêmico');
reset role;
