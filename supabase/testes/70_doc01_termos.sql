-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- DOC-01a: checklist de termos (estado, link, dispensa, quem vê). Inclui o que deve ser negado.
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
-- uma turma do HIST-03 ligada ao processo publicado
insert into public.turmas (codigo, titulo, inicio, fim, situacao, processo_id)
  select '2031.2', 'Turma 2031.2 (HIST-03)', date '2026-07-01', date '2026-12-31', 'em_andamento', id
  from public.processos_seletivos where titulo = 'Turma 2026.2';
grant select on all tables in schema public to authenticated;

create function teste.est(p text) returns text language sql stable security definer as
  $$ select estado from public.presenca_termos where aprovado_id = teste.apr(p) $$;
grant execute on function teste.est(text) to authenticated;

-- ------------------------------------------------------------
-- Visitante e logado sem cargo: nada
-- ------------------------------------------------------------
set role anon;
select teste.nega($$ select * from public.termos_lista() $$, 'visitante não lista termos');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue') $$, 'visitante não registra termo');
reset role;
set role authenticated;
select teste.como('membro');
select teste.nega($$ select * from public.termos_lista() $$, 'membro sem cargo não lista termos');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue') $$, 'membro sem cargo não registra termo');

-- ------------------------------------------------------------
-- Cargos que não são do Administrativo: nem veem (nem pelo banco)
-- ------------------------------------------------------------
select teste.como('col_adm');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Bia Teste'), 'entregue', 'https://drive.google.com/bia') $$) = 1, 'preparo: colaborador do administrativo registra termo da Bia');
select teste.como('dir_acad');
select teste.nega($$ select * from public.termos_lista() $$, 'diretor do acadêmico não lista termos');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue') $$, 'diretor do acadêmico não registra termo');
select teste.ok((select count(*) from public.presenca_termos) = 0, 'diretor do acadêmico não lê a tabela de termos');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = true $$) = 0, 'diretor do acadêmico não altera termo (nenhuma linha)');
select teste.ok((select count(*) from public.presenca_alunos((select id from teste.turma))) = 2, 'a presença segue funcionando para o acadêmico');
select teste.ok((select not bool_or(termo_assinado) and bool_and(link_termo is null) from public.presenca_alunos((select id from teste.turma))), 'a lista da presença não entrega termo nem link ao acadêmico');
select teste.como('col_acad');
select teste.nega($$ select * from public.termos_lista() $$, 'colaborador do acadêmico não lista termos');
select teste.como('dir_mkt');
select teste.nega($$ select * from public.termos_lista() $$, 'diretor de marketing não lista termos');
select teste.ok((select count(*) from public.presenca_termos) = 0, 'marketing não lê a tabela de termos');
select teste.como('col_parc');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'dispensado', null, 'bolsista') $$, 'colaborador de parcerias não registra');
select teste.como('dir_tec');
select teste.nega($$ select * from public.termos_lista() $$, 'diretor de tecnologia não lista termos');

-- ------------------------------------------------------------
-- Quem gerencia: Administrativo, presidente, admin
-- ------------------------------------------------------------
select teste.como('col_adm');
select teste.ok((select count(*) from public.termos_lista()) = 2, 'colaborador do administrativo vê só a turma publicada (2 pessoas)');
select teste.ok((select estado from public.termos_lista() where nome = 'Ana Teste') = 'pendente', 'sem registro = pendente');
select teste.ok((select estado = 'entregue' and link_termo = 'https://drive.google.com/bia' and entregue_em = (now() at time zone 'America/Sao_Paulo')::date
                 from public.termos_lista() where nome = 'Bia Teste'), 'entregue traz link e data');
select teste.ok((select turma_codigo = '2031.2' from public.termos_lista() where nome = 'Ana Teste'), 'a lista traz o código da turma do HIST-03');
select teste.ok((select atualizado_por = 'col_adm' and atualizado_em > now() - interval '1 minute' from public.termos_lista() where nome = 'Bia Teste'), 'a lista mostra quem mudou e quando');
select teste.ok((select assinado from public.presenca_termos where aprovado_id = teste.apr('Bia Teste')), 'entregue liga o "assinado" da Presença');
select teste.ok((select termo_assinado from public.presenca_alunos((select id from teste.turma)) where nome = 'Bia Teste'), 'a Presença mostra entregue para quem gerencia');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'dispensado', null, 'Bolsista de outra turma') $$) = 1, 'dispensa com motivo');
select teste.ok((select estado = 'dispensado' and dispensa_motivo = 'Bolsista de outra turma' and not assinado and entregue_em is null
                 from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')), 'dispensado guarda o motivo e não conta como assinado');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'dispensado') $$, 'dispensa sem motivo é recusada', '22023');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'dispensado', null, '  ab ') $$, 'motivo curto é recusado', '22023');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'talvez') $$, 'estado inválido é recusado', '22023');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'javascript:alert(1)') $$, 'link javascript: é recusado', '23514');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'ftp://x.com/a') $$, 'link ftp é recusado', '23514');
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'https://x.com/a b') $$, 'link com espaço é recusado', '23514');
select teste.nega($$ select public.termo_registrar(gen_random_uuid(), 'entregue') $$, 'pessoa que não existe é recusada', '23503');
select teste.ok(teste.est('Ana Teste') = 'dispensado', 'os erros acima não mudaram nada');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'https://drive.google.com/ana') $$) = 1, 'dispensado vira entregue');
select teste.ok((select dispensa_motivo is null and assinado from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')), 'o motivo some ao entregar');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'pendente') $$) = 1, 'volta a pendente');
select teste.ok((select link_termo is null and entregue_em is null and not assinado from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')), 'pendente limpa link e data');
-- compatibilidade com a caixa "termo assinado" da Presença
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = true where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'a caixa da Presença marca');
select teste.ok(teste.est('Ana Teste') = 'entregue', 'marcar a caixa vira entregue');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = false where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'a caixa da Presença desmarca');
select teste.ok(teste.est('Ana Teste') = 'pendente', 'desmarcar a caixa vira pendente');
-- link: só https (o check da PRES-01 aceitava http)
select teste.nega($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'http://drive.google.com/a') $$, 'termo_registrar recusa http://', '23514');
select teste.nega($$ update public.presenca_termos set link_termo = 'http://exemplo.org/doc' where aprovado_id = teste.apr('Ana Teste') $$, 'a Presença também recusa http://', '23514');
select teste.ok(teste.linhas($$ update public.presenca_termos set link_termo = 'https://exemplo.org/doc' where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'https é aceito (caminho da Presença)');
-- desmarcar pela Presença zera o link, como termo_registrar
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = true where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'marca pela Presença');
select teste.ok(teste.linhas($$ update public.presenca_termos set assinado = false where aprovado_id = teste.apr('Ana Teste') $$) = 1, 'desmarca pela Presença');
select teste.ok((select link_termo is null from public.presenca_termos where aprovado_id = teste.apr('Ana Teste')), 'desmarcar pela Presença zera o link');
-- dispensado: o caminho da Presença não desfaz
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'dispensado', null, 'Veterano') $$) = 1, 'dispensa a Ana');
select teste.nega($$ update public.presenca_termos set assinado = true where aprovado_id = teste.apr('Ana Teste') $$, 'a caixa da Presença não transforma dispensado em entregue', '22023');
select teste.nega($$ update public.presenca_termos set link_termo = 'https://x.com/a' where aprovado_id = teste.apr('Ana Teste') $$, 'o link da Presença não mexe em dispensado', '22023');
select teste.ok(teste.est('Ana Teste') = 'dispensado', 'segue dispensado');
select teste.ok((select termo_dispensado from public.presenca_alunos((select id from teste.turma)) where nome = 'Ana Teste'), 'a lista da Presença avisa que está dispensado');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'pendente') $$) = 1, 'termo_registrar volta a pendente');
select teste.como('dir_acad');
select teste.ok((select not bool_or(termo_dispensado) from public.presenca_alunos((select id from teste.turma))), 'quem não gerencia não vê a dispensa');
select teste.como('col_adm');
-- o navegador não escreve nas colunas novas nem no carimbo
select teste.nega($$ update public.presenca_termos set estado = 'entregue' $$, 'não grava estado direto na tabela');
select teste.nega($$ update public.presenca_termos set dispensa_motivo = 'x' $$, 'não grava motivo direto na tabela');
select teste.nega($$ update public.presenca_termos set entregue_em = '2020-01-01' $$, 'não grava a data direto na tabela');
select teste.nega($$ update public.presenca_termos set marcado_por = null $$, 'ninguém altera o carimbo');
select teste.nega($$ delete from public.presenca_termos $$, 'ninguém apaga termo');
select teste.nega($$ select * from public.termos_lista() where false; select public.termo_registrar(teste.apr('Carla Oculta'), 'entregue') $$, 'administrativo não registra termo de turma não publicada', '22023');
select teste.ok((select count(*) from public.termos_lista() where nome = 'Carla Oculta') = 0, 'administrativo não vê pessoa de turma não publicada');

select teste.como('dir_adm');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Ana Teste'), 'entregue', 'https://drive.google.com/ana2') $$) = 1, 'diretor do administrativo registra');
select teste.ok((select atualizado_por from public.termos_lista() where nome = 'Ana Teste') = 'dir_adm', 'o carimbo é de quem mudou por último');
select teste.como('giovanna');
select teste.ok((select count(*) from public.termos_lista()) = 3, 'presidente vê também a turma não publicada');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Carla Oculta'), 'dispensado', null, 'Transferida') $$) = 1, 'presidente registra em turma não publicada');
select teste.como('admin');
select teste.ok((select count(*) from public.termos_lista()) = 3, 'admin (cargo) lista');
select teste.como('admin_painel');
select teste.ok((select count(*) from public.termos_lista()) = 3, 'admin do painel lista');
select teste.ok(teste.linhas($$ select public.termo_registrar(teste.apr('Bia Teste'), 'pendente') $$) = 1, 'admin do painel registra');
select teste.ok((select termo_assinado from public.presenca_alunos((select id from teste.turma)) where nome = 'Ana Teste'), 'a Presença mostra o termo da Ana ao admin');

-- só chaves: nada de dado pessoal na tabela
select teste.ok(not exists (select 1 from information_schema.columns where table_name = 'presenca_termos'
  and column_name in ('nome', 'email', 'telefone', 'whatsapp')), 'tabela segue sem dado pessoal');
reset role;
-- (a reaplicação da migration já é testada no começo do rodar.sh)
select teste.ok((select count(*) from public.presenca_termos) = 3, 'três registros existem antes de reaplicar');
