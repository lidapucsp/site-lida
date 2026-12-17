-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- PERM-05: quem edita o conteúdo do site, por área. Inclui o que deve ser negado.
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

-- Tabela -> área dona
create table teste.donos (tabela text primary key, area text not null, sufixo text not null);
insert into teste.donos values
  ('eventos', 'marketing', 'ativo'), ('publicacoes', 'marketing', 'ativo'),
  ('calendario', 'academico', 'ativo'), ('aulas', 'academico', 'ativo'), ('materiais', 'academico', 'ativo'),
  ('membros', 'administrativo', 'ativo'), ('processos_seletivos', 'administrativo', 'exibir_site');
grant select on teste.donos to anon, authenticated;

insert into teste.pessoas (apelido) values
  ('admin'), ('giovanna'), ('dir_mkt'), ('col_mkt'), ('dir_acad'), ('col_acad'),
  ('dir_adm'), ('col_adm'), ('dir_tec'), ('col_parc'), ('dupla'), ('membro'), ('admin_painel');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('admin', 'admin', null), ('giovanna', 'presidente', null),
  ('dir_mkt', 'diretor', 'marketing'), ('col_mkt', 'colaborador', 'marketing'),
  ('dir_acad', 'diretor', 'academico'), ('col_acad', 'colaborador', 'academico'),
  ('dir_adm', 'diretor', 'administrativo'), ('col_adm', 'colaborador', 'administrativo'),
  ('dir_tec', 'diretor', 'tecnologia'), ('col_parc', 'colaborador', 'parcerias'),
  ('dupla', 'colaborador', 'academico'), ('dupla', 'colaborador', 'marketing')
) v(a, c, ar);

-- Conteúdo de partida: um ativo e um oculto em cada tabela
do $$
declare d record;
begin
  for d in select * from teste.donos loop
    execute format('insert into public.%I (titulo, %I) values (%L, true), (%L, false)',
      d.tabela, d.sufixo, 'visivel', 'oculto');
  end loop;
end $$;
insert into public.eixos (titulo, ativo) values ('visivel', true), ('oculto', false);
insert into public.comunicados (titulo) values ('c1');
insert into public.contatos (titulo) values ('x1');
do $$
declare t text;
begin
  foreach t in array array['infos', 'requisitos', 'compromissos', 'cronograma', 'faqs',
                           'resultados_anteriores', 'aprovados'] loop
    execute format('insert into public.processo_seletivo_%s (processo_id, texto)
      select id, %L from public.processos_seletivos where titulo = %L', t, 'filho oculto', 'oculto');
  end loop;
end $$;

create function teste.cria(p_tabela text, p_sufixo text) returns integer language plpgsql as $$
begin
  return teste.linhas(format('insert into public.%I (titulo, %I) values (%L, true)', p_tabela, p_sufixo, 'novo'));
end $$;
-- tentativa de criar: devolve 1 se criou, 0 se não; recusa do RLS vira 0
create function teste.tenta_criar(p_tabela text, p_sufixo text) returns integer language plpgsql as $$
begin
  return teste.cria(p_tabela, p_sufixo);
exception when insufficient_privilege then return 0;
end $$;
-- ... altera o item oculto (precisa vê-lo e poder gravá-lo)
create function teste.tenta_alterar(p_tabela text, p_sufixo text) returns integer language plpgsql as $$
begin
  return teste.linhas(format('update public.%I set titulo = titulo where %I = false', p_tabela, p_sufixo));
exception when insufficient_privilege then return 0;
end $$;
create function teste.tenta_apagar(p_tabela text) returns integer language plpgsql as $$
begin
  return teste.linhas(format('delete from public.%I where titulo = %L', p_tabela, 'novo'));
exception when insufficient_privilege then return 0;
end $$;
-- ... roda o ciclo em todas as tabelas de uma área: devolve quantas aceitaram criar+alterar+apagar
create function teste.ciclo(p_area text) returns integer language plpgsql as $$
declare d record; n integer := 0;
begin
  for d in select * from teste.donos where area = p_area loop
    if teste.tenta_criar(d.tabela, d.sufixo) = 1
       and teste.tenta_alterar(d.tabela, d.sufixo) >= 1
       and teste.tenta_apagar(d.tabela) = 1 then
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
create function teste.tabelas(p_area text) returns integer
  language sql stable as $$ select count(*)::int from teste.donos where area = p_area $$;

-- ------------------------------------------------------------
-- Visitante: lê só o ativo e não escreve nada
-- ------------------------------------------------------------
set role anon;
select teste.ok((select count(*) from public.eventos) = 1, 'visitante só vê evento ativo');
select teste.ok((select count(*) from public.membros) = 1, 'visitante só vê membro ativo');
select teste.ok((select count(*) from public.processos_seletivos) = 1, 'visitante só vê processo exibido');
select teste.ok((select count(*) from public.processo_seletivo_faqs) = 0, 'visitante não vê filho de processo oculto');
select teste.nega($$ insert into public.eventos (titulo) values ('x') $$, 'visitante não cria evento');
select teste.nega($$ update public.eventos set titulo = 'x' $$, 'visitante não altera evento');
select teste.nega($$ delete from public.membros $$, 'visitante não apaga membro');
select teste.nega($$ select lida_interno.edita_conteudo('marketing') $$, 'visitante não executa a função');
select teste.ok((select count(*) from public.aulas) = 0, 'visitante não lê reuniões');
reset role;
set role authenticated;

-- ------------------------------------------------------------
-- Membro sem cargo: lê o que é de membro e não escreve
-- ------------------------------------------------------------
select teste.como('membro');
select teste.ok(lida_interno.edita_conteudo('marketing') is false, 'membro não edita marketing');
select teste.ok(lida_interno.edita_conteudo_geral() is false, 'membro não edita o geral');
select teste.ok((select count(*) from public.eventos) = 1, 'membro não vê evento oculto');
select teste.ok((select count(*) from public.aulas) = 1, 'membro vê reunião ativa só');
select teste.ok(teste.ciclo('marketing') = 0, 'membro: nada em marketing');
select teste.ok(teste.ciclo('academico') = 0, 'membro: nada em acadêmico');
select teste.ok(teste.ciclo('administrativo') = 0, 'membro: nada em administrativo');
select teste.ok(teste.tenta_criar('eventos', 'ativo') = 0, 'membro não cria evento');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'x' $$) = 0, 'membro não altera eixo');
select teste.ok((select count(*) from public.comunicados) = 0, 'membro não lê comunicados');

-- ------------------------------------------------------------
-- Cada colaborador e diretor: só a própria área
-- ------------------------------------------------------------
select teste.como('col_mkt');
select teste.ok(lida_interno.edita_conteudo('marketing'), 'colaborador edita a própria área');
select teste.ok(not lida_interno.edita_conteudo('academico'), 'colaborador não edita outra área');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing'), 'col. marketing: eventos e publicações (criar, alterar oculto, apagar)');
select teste.ok(teste.ciclo('academico') = 0, 'col. marketing: nada no acadêmico');
select teste.ok(teste.ciclo('administrativo') = 0, 'col. marketing: nada no administrativo');
select teste.ok((select count(*) from public.eventos where titulo = 'oculto') = 1, 'col. marketing vê o evento oculto');
select teste.ok(teste.linhas($$ update public.eventos set ativo = false where titulo = 'visivel' $$) = 1, 'col. marketing desativa evento (soft delete)');
select teste.ok(teste.linhas($$ update public.eventos set ativo = true where titulo = 'visivel' $$) = 1, 'col. marketing reativa evento');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'x' $$) = 0, 'col. marketing não altera eixo');
select teste.ok(teste.tenta_criar('eixos', 'ativo') = 0, 'col. marketing não cria eixo');
select teste.ok(teste.linhas($$ update public.comunicados set titulo = 'x' $$) = 0, 'col. marketing não altera comunicados');

select teste.como('dir_mkt');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing'), 'dir. marketing edita marketing');
select teste.ok(teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'dir. marketing não edita as outras');

select teste.como('col_acad');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico'), 'col. acadêmico: calendário, reuniões e materiais');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('administrativo') = 0, 'col. acadêmico não edita as outras');
select teste.ok((select count(*) from public.materiais) = 2, 'col. acadêmico vê material oculto');
select teste.como('dir_acad');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico'), 'dir. acadêmico edita acadêmico');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('administrativo') = 0, 'dir. acadêmico não edita as outras');

select teste.como('col_adm');
select teste.ok(teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'col. administrativo: membros e processo seletivo');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') = 0, 'col. administrativo não edita as outras');
-- as 7 tabelas filhas do processo seletivo
do $$
declare t text; n integer := 0;
begin
  foreach t in array array['infos', 'requisitos', 'compromissos', 'cronograma', 'faqs',
                           'resultados_anteriores', 'aprovados'] loop
    if teste.linhas(format('insert into public.processo_seletivo_%s (processo_id, texto)
         select id, %L from public.processos_seletivos limit 1', t, 'novo')) = 1
       and teste.linhas(format('update public.processo_seletivo_%s set texto = texto where texto = %L',
         t, 'filho oculto')) = 1
       and teste.linhas(format('delete from public.processo_seletivo_%s where texto = %L', t, 'novo')) = 1
    then n := n + 1; end if;
  end loop;
  perform teste.ok(n = 7, 'col. administrativo edita as 7 tabelas do processo seletivo');
end $$;
select teste.como('dir_adm');
select teste.ok(teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'dir. administrativo edita administrativo');

-- ------------------------------------------------------------
-- Escalada e cargos sem área de conteúdo
-- ------------------------------------------------------------
select teste.como('dir_tec');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') + teste.ciclo('administrativo') = 0,
  'diretor de tecnologia não edita conteúdo');
select teste.como('col_parc');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') + teste.ciclo('administrativo') = 0,
  'colaborador de parcerias não edita conteúdo');
-- trocar de cargo por conta própria não funciona
select teste.como('col_mkt');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('col_mkt'), 'colaborador', 'academico') $$,
  'colaborador não se dá cargo em outra área');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('col_mkt'), 'presidente') $$,
  'colaborador não se faz presidente');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set area_id = 'academico' where pessoa_id = teste.id('col_mkt') $$) = 0,
  'colaborador não muda a própria área');
select teste.ok(teste.ciclo('academico') = 0, 'e continua sem editar o acadêmico');
select teste.ok(teste.linhas($$ update public.profiles set is_admin = true where id = teste.id('col_mkt') $$) = 0,
  'colaborador não se faz admin do painel');
select teste.ok(teste.ciclo('academico') = 0, 'e ainda sem acadêmico');
-- quem tem duas áreas edita as duas, e só elas
select teste.como('dupla');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico') and teste.ciclo('marketing') = teste.tabelas('marketing'),
  'quem tem duas áreas edita as duas');
select teste.ok(teste.ciclo('administrativo') = 0, 'e só elas');
-- perder o cargo = perder o acesso
reset role;
delete from public.pessoas_cargos where pessoa_id = teste.id('col_acad');
set role authenticated;
select teste.como('col_acad');
select teste.ok(teste.ciclo('academico') = 0, 'sem o cargo, deixa de editar');

-- ------------------------------------------------------------
-- Admin e presidente: tudo
-- ------------------------------------------------------------
select teste.como('admin');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing')
  and teste.ciclo('academico') = teste.tabelas('academico')
  and teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'admin (cargo) edita as três áreas');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'eixo' where titulo = 'oculto' $$) = 1, 'admin (cargo) edita eixos');
select teste.como('giovanna');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing')
  and teste.ciclo('academico') = teste.tabelas('academico')
  and teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'presidente edita as três áreas');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'eixo2' where titulo = 'eixo' $$) = 1, 'presidente edita eixos');
select teste.ok(teste.linhas($$ update public.comunicados set titulo = 'x' $$) = 0, 'presidente (só cargo) não altera comunicados: segue só do admin do painel');
select teste.como('admin_painel');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing')
  and teste.ciclo('academico') = teste.tabelas('academico')
  and teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'admin do painel (is_admin) segue editando tudo');
select teste.ok(teste.linhas($$ update public.comunicados set titulo = 'x' $$) = 1, 'admin do painel segue editando comunicados');
select teste.ok(teste.linhas($$ update public.contatos set titulo = 'y' $$) = 1, 'admin do painel segue editando contatos');

-- contatos e comunicados nunca abrem para as áreas
select teste.como('dir_adm');
select teste.ok(teste.linhas($$ update public.comunicados set titulo = 'z' $$) = 0, 'diretor não altera comunicados');
select teste.ok(teste.linhas($$ delete from public.contatos $$) = 0, 'diretor não apaga contatos');
select teste.ok((select count(*) from public.contatos) = 0, 'diretor não lê contatos');

-- leitura pública não mudou
reset role;
set role anon;
select teste.ok((select count(*) from public.eventos where titulo = 'oculto') = 0, 'visitante continua sem ver oculto');
select teste.ok((select count(*) from public.eixos) >= 1, 'visitante continua lendo eixos ativos');
