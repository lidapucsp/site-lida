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
  ('dir_adm'), ('col_adm'), ('dir_tec'), ('col_parc'), ('dupla'), ('membro'), ('admin_painel'), ('pres_pura');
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
  ('dupla', 'colaborador', 'academico'), ('dupla', 'colaborador', 'marketing'),
  ('pres_pura', 'presidente', null)
) v(a, c, ar);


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
-- altera os itens ocultos (precisa vê-los e poder gravá-los)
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
-- quantas tabelas da área aceitam criar e alterar (apagar não entra)
create function teste.ciclo(p_area text) returns integer language plpgsql as $$
declare d record; n integer := 0;
begin
  for d in select * from teste.donos where area = p_area loop
    if teste.tenta_criar(d.tabela, d.sufixo) = 1 and teste.tenta_alterar(d.tabela, d.sufixo) >= 1 then
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
-- quantas tabelas da área aceitam apagar os itens "novo" (criados por ciclo)
create function teste.apaga(p_area text) returns integer language plpgsql as $$
declare d record; n integer := 0;
begin
  for d in select * from teste.donos where area = p_area loop
    if teste.tenta_apagar(d.tabela) >= 1 then n := n + 1; end if;
  end loop;
  return n;
end $$;
create function teste.tabelas(p_area text) returns integer
  language sql stable as $$ select count(*)::int from teste.donos where area = p_area $$;
-- quantos "novo" existem (rodar como dono, sem RLS)
create function teste.novos() returns integer language sql stable security definer as $$
  select ((select count(*) from public.eventos where titulo = 'novo')
        + (select count(*) from public.membros where titulo = 'novo')
        + (select count(*) from public.materiais where titulo = 'novo'))::int $$;
create function teste.tudo(p_nome text) returns void language plpgsql as $$
begin
  perform teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing')
    and teste.ciclo('academico') = teste.tabelas('academico')
    and teste.ciclo('administrativo') = teste.tabelas('administrativo'), p_nome || ': cria e altera nas três áreas');
  perform teste.ok(teste.apaga('marketing') = teste.tabelas('marketing')
    and teste.apaga('academico') = teste.tabelas('academico')
    and teste.apaga('administrativo') = teste.tabelas('administrativo'), p_nome || ': apaga nas três áreas');
end $$;
-- uma linha das tabelas do painel: quantas a pessoa consegue alterar
create function teste.painel() returns integer language plpgsql as $$
declare t text; n integer := 0;
begin
  foreach t in array array['comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe',
      'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    n := n + teste.linhas(format('update public.%I set titulo = case when titulo = %L then %L else %L end where titulo in (%L, %L)', t, 'item', 'item.', 'item', 'item', 'item.'));
  end loop;
  return n;
exception when insufficient_privilege then return n;
end $$;
create function teste.painel_apaga() returns integer language plpgsql as $$
declare t text; n integer := 0;
begin
  foreach t in array array['comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe',
      'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    n := n + teste.linhas(format('delete from public.%I where titulo = %L', t, 'descartavel'));
  end loop;
  return n;
end $$;
create function teste.perfil(p_apelido text) returns uuid language sql stable as
  $$ select teste.id(p_apelido) $$;

-- Conteúdo de partida: um ativo e um oculto em cada tabela
do $$
declare d record; t text;
begin
  for d in select * from teste.donos loop
    execute format('insert into public.%I (titulo, %I) values (%L, true), (%L, false)',
      d.tabela, d.sufixo, 'visivel', 'oculto');
  end loop;
  foreach t in array array['comunicados', 'contatos', 'tarefas', 'equipes', 'funcoes_equipe', 'membros_equipe',
      'metricas_membros', 'tarefas_ecossistema', 'entregas', 'comunicados_ecossistema'] loop
    execute format('insert into public.%I (titulo) values (%L), (%L)', t, 'item', 'descartavel');
  end loop;
  foreach t in array array['infos', 'requisitos', 'compromissos', 'cronograma', 'faqs',
                           'resultados_anteriores', 'aprovados'] loop
    execute format('insert into public.processo_seletivo_%s (processo_id, texto)
      select id, %L from public.processos_seletivos where titulo = %L', t, 'filho oculto', 'oculto');
  end loop;
end $$;
insert into public.eixos (titulo, ativo) values ('visivel', true), ('oculto', false);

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
select teste.nega($$ select lida_interno.eu_presidente() $$, 'visitante não executa a função da presidente');
select teste.ok((select count(*) from public.aulas) = 0, 'visitante não lê reuniões');
select teste.ok((select count(*) from public.comunicados) = 0, 'visitante não lê comunicados');
select teste.nega($$ update public.contatos set titulo = 'x' $$, 'visitante não altera contatos');
reset role;
set role authenticated;

-- ------------------------------------------------------------
-- Membro sem cargo
-- ------------------------------------------------------------
select teste.como('membro');
select teste.ok(lida_interno.edita_conteudo('marketing') is false, 'membro não edita marketing');
select teste.ok(lida_interno.apaga_conteudo('marketing') is false, 'membro não apaga marketing');
select teste.ok(lida_interno.edita_conteudo_geral() is false, 'membro não edita o geral');
select teste.ok(lida_interno.eu_presidente() is false, 'membro não é presidente');
select teste.ok((select count(*) from public.eventos) = 1, 'membro não vê evento oculto');
select teste.ok((select count(*) from public.aulas) = 1, 'membro vê reunião ativa só');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'membro: nada cria nem altera');
select teste.ok(teste.apaga('marketing') + teste.apaga('academico') + teste.apaga('administrativo') = 0, 'membro: nada apaga');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'x' $$) = 0, 'membro não altera eixo');
select teste.ok(teste.painel() = 0, 'membro não altera nada do painel');
select teste.ok(teste.painel_apaga() = 0, 'membro não apaga nada do painel');
select teste.ok((select count(*) from public.comunicados) = 0, 'membro não lê comunicados');
select teste.ok((select count(*) from public.contatos) = 0, 'membro não lê contatos');
select teste.ok(teste.linhas($$ update public.profiles set full_name = 'x' where id = teste.id('col_mkt') $$) = 0, 'membro não altera perfil alheio');
select teste.nega($$ update public.profiles set is_admin = true where id = teste.id('membro') $$, 'membro não se faz admin');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'presidente') $$, 'membro não se faz presidente');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'admin') $$, 'membro não se faz admin pelos cargos');

-- ------------------------------------------------------------
-- Colaborador: cria, edita e desativa na própria área; NÃO apaga
-- ------------------------------------------------------------
select teste.como('col_mkt');
select teste.ok(lida_interno.edita_conteudo('marketing') and not lida_interno.edita_conteudo('academico'), 'colaborador edita só a própria área');
select teste.ok(lida_interno.apaga_conteudo('marketing') is false, 'colaborador não apaga de vez nem na própria área');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing'), 'col. marketing: cria e altera eventos e publicações (inclusive ocultos)');
select teste.ok(teste.apaga('marketing') = 0, 'col. marketing NÃO apaga eventos nem publicações');
select teste.ok(teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'col. marketing: nada nas outras áreas');
select teste.ok(teste.apaga('academico') + teste.apaga('administrativo') = 0, 'col. marketing: nada apaga nas outras');
select teste.ok((select count(*) from public.eventos where titulo = 'oculto') = 1, 'col. marketing vê o evento oculto');
select teste.ok(teste.linhas($$ update public.eventos set ativo = false where titulo = 'visivel' $$) = 1, 'col. marketing desativa evento (soft delete)');
select teste.ok(teste.linhas($$ update public.eventos set ativo = true where titulo = 'visivel' $$) = 1, 'col. marketing reativa evento');
select teste.ok(teste.linhas($$ delete from public.eventos where titulo = 'visivel' $$) = 0, 'col. marketing não apaga evento visível');
select teste.ok(teste.linhas($$ delete from public.publicacoes $$) = 0, 'col. marketing não esvazia publicações');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'x' $$) = 0, 'col. marketing não altera eixo');
select teste.ok(teste.tenta_criar('eixos', 'ativo') = 0, 'col. marketing não cria eixo');
select teste.ok(teste.painel() = 0, 'col. marketing não altera nada do painel');
select teste.ok(teste.linhas($$ update public.profiles set full_name = 'x' where id = teste.id('membro') $$) = 0, 'col. marketing não altera perfil alheio');
select teste.nega($$ update public.profiles set is_admin = true where id = teste.id('col_mkt') $$, 'col. marketing não se faz admin do painel');
select teste.nega($$ update public.tarefas_ecossistema set titulo = 'x' $$, 'colaborador não muda campos além do status (SEG-02 mantida)');
select teste.ok(teste.linhas($$ update public.tarefas_ecossistema set status = 'em_andamento' $$) = 2, 'colaborador segue mudando o status (SEG-02 mantida)');
select teste.nega($$ update public.comunicados_ecossistema set titulo = 'x' $$, 'colaborador só marca comunicado como lido (SEG-02 mantida)');
reset role;
select teste.ok(teste.novos() >= 1, 'os itens criados pelo colaborador continuam lá (nada foi apagado)');
set role authenticated;

select teste.como('col_acad');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico'), 'col. acadêmico: cria e altera calendário, reuniões e materiais');
select teste.ok(teste.apaga('academico') = 0, 'col. acadêmico NÃO apaga');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('administrativo') = 0, 'col. acadêmico não edita as outras');
select teste.ok((select count(*) from public.materiais) >= 2, 'col. acadêmico vê material oculto');

select teste.como('col_adm');
select teste.ok(teste.ciclo('administrativo') = teste.tabelas('administrativo'), 'col. administrativo: cria e altera membros e processo seletivo');
select teste.ok(teste.apaga('administrativo') = 0, 'col. administrativo NÃO apaga');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') = 0, 'col. administrativo não edita as outras');
-- as 7 tabelas filhas do processo seletivo: cria e altera, mas não apaga
do $$
declare t text; n integer := 0; m integer := 0;
begin
  foreach t in array array['infos', 'requisitos', 'compromissos', 'cronograma', 'faqs',
                           'resultados_anteriores', 'aprovados'] loop
    if teste.linhas(format('insert into public.processo_seletivo_%s (processo_id, texto)
         select id, %L from public.processos_seletivos limit 1', t, 'novo')) = 1
       and teste.linhas(format('update public.processo_seletivo_%s set texto = texto where texto = %L',
         t, 'filho oculto')) = 1
    then n := n + 1; end if;
    m := m + teste.linhas(format('delete from public.processo_seletivo_%s', t));
  end loop;
  perform teste.ok(n = 7, 'col. administrativo cria e altera as 7 tabelas do processo seletivo');
  perform teste.ok(m = 0, 'col. administrativo não apaga aprovados, FAQ nem nenhum filho do processo');
end $$;

-- a cascata: apagar o processo leva os filhos, então só quem pode apagar chega lá
reset role;
insert into public.processos_seletivos (titulo, exibir_site) values ('cascata', true);
insert into public.processo_seletivo_aprovados (processo_id, texto) select id, 'ap' from public.processos_seletivos where titulo = 'cascata';
insert into public.processo_seletivo_faqs (processo_id, texto) select id, 'faq' from public.processos_seletivos where titulo = 'cascata';
set role authenticated;
select teste.como('col_adm');
select teste.ok(teste.linhas($$ delete from public.processos_seletivos where titulo = 'cascata' $$) = 0, 'colaborador não apaga o processo seletivo (e não dispara a cascata)');
select teste.ok((select count(*) from public.processo_seletivo_aprovados where texto = 'ap') = 1
  and (select count(*) from public.processo_seletivo_faqs where texto = 'faq') = 1, 'aprovados e FAQ continuam');
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ delete from public.processos_seletivos where titulo = 'cascata' $$) = 0, 'diretor de outra área não apaga o processo seletivo');
select teste.como('dir_adm');
select teste.ok(teste.linhas($$ delete from public.processos_seletivos where titulo = 'cascata' $$) = 1, 'diretor administrativo apaga o processo');
select teste.ok((select count(*) from public.processo_seletivo_aprovados where texto = 'ap') = 0
  and (select count(*) from public.processo_seletivo_faqs where texto = 'faq') = 0, 'e a cascata leva aprovados e FAQ (esperado)');

-- ------------------------------------------------------------
-- Diretor: cria, edita, desativa e APAGA na própria área
-- ------------------------------------------------------------
select teste.como('dir_mkt');
select teste.ok(lida_interno.apaga_conteudo('marketing') and not lida_interno.apaga_conteudo('academico'), 'diretor apaga só na própria área');
select teste.ok(teste.ciclo('marketing') = teste.tabelas('marketing') and teste.apaga('marketing') = teste.tabelas('marketing'), 'dir. marketing cria, altera e apaga');
select teste.ok(teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'dir. marketing não edita as outras');
select teste.ok(teste.apaga('academico') + teste.apaga('administrativo') = 0, 'dir. marketing não apaga nas outras');
select teste.como('dir_acad');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico') and teste.apaga('academico') = teste.tabelas('academico'), 'dir. acadêmico cria, altera e apaga');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('administrativo') + teste.apaga('marketing') + teste.apaga('administrativo') = 0, 'dir. acadêmico não mexe nas outras');
select teste.como('dir_adm');
select teste.ok(teste.ciclo('administrativo') = teste.tabelas('administrativo') and teste.apaga('administrativo') = teste.tabelas('administrativo'), 'dir. administrativo cria, altera e apaga');
select teste.ok(teste.painel() = 0 and teste.painel_apaga() = 0, 'diretor não mexe no painel (comunicados, contatos...)');
select teste.ok((select count(*) from public.contatos) = 0, 'diretor não lê contatos');

-- ------------------------------------------------------------
-- Escalada e cargos sem área de conteúdo
-- ------------------------------------------------------------
select teste.como('dir_tec');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'diretor de tecnologia não edita conteúdo');
select teste.ok(teste.apaga('marketing') + teste.apaga('academico') + teste.apaga('administrativo') = 0, 'nem apaga');
select teste.como('col_parc');
select teste.ok(teste.ciclo('marketing') + teste.ciclo('academico') + teste.ciclo('administrativo') = 0, 'colaborador de parcerias não edita conteúdo');
select teste.como('col_mkt');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('col_mkt'), 'colaborador', 'academico') $$, 'colaborador não se dá cargo em outra área');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('col_mkt'), 'presidente') $$, 'colaborador não se faz presidente');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('col_mkt'), 'diretor', 'marketing') $$, 'colaborador não se promove a diretor');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set cargo = 'diretor' where pessoa_id = teste.id('col_mkt') $$) = 0, 'colaborador não muda o próprio cargo');
select teste.ok(teste.linhas($$ update public.pessoas_cargos set area_id = 'academico' where pessoa_id = teste.id('col_mkt') $$) = 0, 'colaborador não muda a própria área');
select teste.ok(teste.ciclo('academico') = 0 and teste.apaga('marketing') = 0, 'e continua sem acadêmico nem apagar');
select teste.como('dupla');
select teste.ok(teste.ciclo('academico') = teste.tabelas('academico') and teste.ciclo('marketing') = teste.tabelas('marketing'), 'quem tem duas áreas edita as duas');
select teste.ok(teste.ciclo('administrativo') = 0 and teste.apaga('academico') + teste.apaga('marketing') = 0, 'e só elas, sem apagar (é colaborador nas duas)');
reset role;
delete from public.pessoas_cargos where pessoa_id = teste.id('col_acad');
set role authenticated;
select teste.como('col_acad');
select teste.ok(teste.ciclo('academico') = 0, 'sem o cargo, deixa de editar');

-- ------------------------------------------------------------
-- Presidente (só o cargo): conteúdo inteiro, apagando, e o painel todo, menos conceder admin
-- ------------------------------------------------------------
select teste.como('pres_pura');
select teste.ok(lida_interno.eu_presidente(), 'presidente se reconhece');
select teste.tudo('presidente');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'eixo' where titulo = 'oculto' $$) = 1, 'presidente edita eixos');
select teste.ok(teste.tenta_criar('eixos', 'ativo') = 1, 'presidente cria eixo');
select teste.ok(teste.painel() = 10, 'presidente altera as 10 tabelas do painel');
select teste.ok(teste.painel_apaga() = 10, 'presidente apaga nas 10 tabelas do painel');
select teste.ok((select count(*) from public.contatos) = 1 and (select count(*) from public.comunicados) = 1, 'presidente lê contatos e comunicados');
select teste.ok(teste.linhas($$ update public.tarefas_ecossistema set titulo = 'item' where titulo in ('item', 'item.') $$) = 1, 'presidente edita tarefa do ecossistema por inteiro (gatilho liberado)');
select teste.ok(teste.linhas($$ update public.comunicados_ecossistema set titulo = 'item' where titulo in ('item', 'item.') $$) = 1, 'presidente edita comunicado do ecossistema por inteiro (gatilho liberado)');
-- participantes
select teste.ok(teste.linhas($$ update public.profiles set full_name = 'Nome novo', username = 'u1', cargo = 'x' where id = teste.id('membro') $$) = 1, 'presidente edita nome, usuário e cargo antigo de participante');
select teste.ok(teste.linhas($$ update public.profiles set membro_id = gen_random_uuid() where id = teste.id('membro') $$) = 1, 'presidente edita o vínculo do participante');
select teste.nega($$ update public.profiles set is_admin = true where id = teste.id('membro') $$, 'presidente NÃO concede is_admin');
select teste.nega($$ update public.profiles set is_admin = true where id = teste.id('pres_pura') $$, 'presidente NÃO se faz admin');
select teste.nega($$ update public.profiles set is_admin = false where id = teste.id('admin_painel') $$, 'presidente NÃO tira o is_admin de ninguém');
select teste.nega($$ update public.profiles set id = gen_random_uuid() where id = teste.id('membro') $$, 'presidente não troca o id do perfil');
select teste.ok(teste.linhas($$ delete from public.profiles where id = teste.id('membro') $$) = 0, 'presidente não apaga perfil direto (contas passam por manage-users)');
select teste.nega($$ insert into public.profiles (id) values (gen_random_uuid()) $$, 'presidente não cria perfil direto');
-- cargos: o de admin segue só do admin (PERM-02)
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('membro'), 'admin') $$, 'presidente NÃO dá o cargo de admin');
select teste.nega($$ insert into public.pessoas_cargos (pessoa_id, cargo) values (teste.id('pres_pura'), 'admin') $$, 'presidente NÃO se dá o cargo de admin');
select teste.ok(teste.linhas($$ delete from public.pessoas_cargos where cargo = 'admin' $$) = 0, 'presidente NÃO tira o cargo de admin');
select teste.ok(teste.linhas($$ insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values (teste.id('membro'), 'colaborador', 'parcerias') $$) = 1, 'presidente segue dando outros cargos');
reset role;
delete from public.pessoas_cargos where pessoa_id = teste.id('membro');
set role authenticated;

-- Giovanna: presidente e diretora de Marketing
select teste.como('giovanna');
select teste.tudo('giovanna');
select teste.nega($$ update public.profiles set is_admin = true where id = teste.id('giovanna') $$, 'giovanna NÃO se faz admin');

-- ------------------------------------------------------------
-- Admin (cargo) e admin do painel (is_admin)
-- ------------------------------------------------------------
select teste.como('admin');
select teste.tudo('admin (cargo)');
select teste.ok(teste.linhas($$ update public.eixos set titulo = 'eixo2' where titulo = 'eixo' $$) = 1, 'admin (cargo) edita eixos');
select teste.ok(teste.painel() = 0, 'admin só com o cargo não ganha o painel de hoje (isso segue com is_admin)');
select teste.como('admin_painel');
select teste.tudo('admin do painel');
select teste.ok(teste.painel() >= 10, 'admin do painel segue editando tudo');
select teste.ok(teste.linhas($$ update public.profiles set is_admin = true where id = teste.id('membro') $$) = 1, 'admin do painel concede is_admin (só ele pode)');
select teste.ok(teste.linhas($$ update public.profiles set is_admin = false where id = teste.id('membro') $$) = 1, 'e retira');

-- leitura pública não mudou
reset role;
set role anon;
select teste.ok((select count(*) from public.eventos where titulo = 'oculto') = 0, 'visitante continua sem ver oculto');
select teste.ok((select count(*) from public.eixos where ativo) >= 1, 'visitante continua lendo eixos ativos');
