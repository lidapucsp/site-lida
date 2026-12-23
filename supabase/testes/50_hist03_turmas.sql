-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- HIST-03/04: acesso por turma, acessos extras, perfis por turma, vínculos, interruptor. Inclui o que deve ser negado.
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
create function teste.linhas(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql; get diagnostics n = row_count; return n;
exception when insufficient_privilege then return -1;
end $$;
-- ids pelo texto (como dono)
create function teste.aula(p text) returns uuid language sql stable security definer as $$ select id from public.aulas where titulo = p $$;
create function teste.mat(p text) returns uuid language sql stable security definer as $$ select id from public.materiais where titulo = p $$;
create function teste.tur(p text) returns uuid language sql stable security definer as $$ select id from public.turmas where codigo = p $$;
create function teste.apr(p text) returns uuid language sql stable security definer as $$ select id from public.processo_seletivo_aprovados where nome = p $$;
-- títulos que a pessoa logada enxerga
create function teste.aulas() returns text language sql stable as
  $$ select coalesce(string_agg(titulo, ',' order by titulo), '') from public.aulas $$;
create function teste.mats() returns text language sql stable as
  $$ select coalesce(string_agg(titulo, ',' order by titulo), '') from public.materiais $$;
create function teste.perfis() returns text language sql stable as
  $$ select coalesce(string_agg(p.apelido, ',' order by p.apelido), '') from teste.pessoas p where p.id in (select id from public.profiles) $$;
create function teste.nperfis() returns integer language sql stable as
  $$ select count(*)::int from teste.pessoas p where p.id in (select id from public.profiles) $$;
grant execute on function teste.aula(text), teste.mat(text), teste.tur(text), teste.apr(text), teste.aulas(), teste.mats(), teste.perfis(), teste.nperfis(),
  teste.linhas(text), teste.ok(boolean, text), teste.nega(text, text, text), teste.como(text), teste.id(text) to anon, authenticated;

insert into teste.pessoas (apelido) values
  ('admin_painel'), ('giovanna'), ('dir_acad'), ('col_acad'), ('dir_adm'), ('col_adm'), ('dir_mkt'), ('col_mkt'),
  ('m22'), ('m21'), ('vet'), ('deslig'), ('sem_turma'), ('extra');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('giovanna', 'presidente', null),
  ('dir_acad', 'diretor', 'academico'), ('col_acad', 'colaborador', 'academico'),
  ('dir_adm', 'diretor', 'administrativo'), ('col_adm', 'colaborador', 'administrativo'),
  ('dir_mkt', 'diretor', 'marketing'), ('col_mkt', 'colaborador', 'marketing')
) v(a, c, ar);

-- Dados de partida (como dono): processo 2026.2 com 2 aprovados, as 2 turmas e o conteúdo
delete from public.processos_seletivos;
delete from public.aulas;
delete from public.materiais;
insert into public.processos_seletivos (titulo, periodo, exibir_site) values ('Seletivo 2026.2', '2026.2', true), ('Seletivo 2026.1', '2026.1', true);
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, n, o from public.processos_seletivos, (values ('Ana Souza Lima', 1), ('Bia Teste', 2)) v(n, o) where titulo = 'Seletivo 2026.2';
update public.turmas set processo_id = (select id from public.processos_seletivos where periodo = '2026.2') where codigo = '2026.2';
update public.turmas set processo_id = (select id from public.processos_seletivos where periodo = '2026.1') where codigo = '2026.1';
insert into public.aulas (titulo, turma_id, data_aula) values
  ('A geral', null, '2026-03-01'), ('A 21', teste.tur('2026.1'), '2026-03-10'), ('A 22', teste.tur('2026.2'), '2026-08-10');
insert into public.aulas (titulo, turma_id, ativo) values ('A 22 oculta', teste.tur('2026.2'), false);
insert into public.materiais (titulo, turma_id, data_material) values
  ('M geral', null, '2026-03-01'), ('M 21', teste.tur('2026.1'), '2026-03-10'), ('M 22', teste.tur('2026.2'), '2026-08-10');
insert into public.turma_membros (turma_id, pessoa_id, situacao)
select teste.tur(t), teste.id(p), s from (values
  ('2026.2', 'm22', 'ativo'), ('2026.1', 'm21', 'ativo'), ('2026.1', 'vet', 'ativo'), ('2026.2', 'vet', 'ativo'),
  ('2026.2', 'deslig', 'desligado'), ('2026.2', 'extra', 'ativo')
) v(t, p, s);
grant select on all tables in schema public to authenticated;

-- ------------------------------------------------------------
-- Interruptor DESLIGADO: nada muda para ninguém (como hoje)
-- ------------------------------------------------------------
select teste.ok(not lida_interno.filtro_ligado(), 'o interruptor nasce desligado');
set role anon;
select teste.nega($$ select count(*) from public.turmas $$, 'visitante não lê turmas');
select teste.nega($$ select count(*) from public.turma_membros $$, 'visitante não lê vínculos');
select teste.nega($$ select count(*) from public.acessos_extras $$, 'visitante não lê acessos extras');
select teste.nega($$ select count(*) from public.acesso_config $$, 'visitante não lê o interruptor');
select teste.nega($$ select * from public.sugerir_vinculos(null) $$, 'visitante não pede sugestões');
select teste.ok((select count(*) from public.aulas) = 0, 'visitante não vê aulas');
reset role;
set role authenticated;

select teste.como('sem_turma');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral', 'desligado: membro sem turma vê todas as aulas ativas (como hoje)');
select teste.ok(teste.mats() = 'M 21,M 22,M geral', 'desligado: membro sem turma vê todos os materiais');
select teste.ok(teste.nperfis() = 14, 'desligado: membro vê todos os perfis (como hoje)');

-- ------------------------------------------------------------
-- LIGA o filtro (como dono) e confere quem vê o quê
-- ------------------------------------------------------------
reset role;
update public.acesso_config set filtro_ativo = true;
set role authenticated;

select teste.como('m22');
select teste.ok(teste.aulas() = 'A 22,A geral', 'membro 2026.2: aulas da turma dele e gerais');
select teste.ok(teste.mats() = 'M 22,M geral', 'membro 2026.2: materiais da turma dele e gerais');
select teste.como('m21');
select teste.ok(teste.aulas() = 'A 21,A geral', 'membro 2026.1 (ex-membro, conta mantida): só a turma dele e geral');
select teste.ok(teste.mats() = 'M 21,M geral', 'membro 2026.1: materiais');
select teste.como('vet');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral', 'veterano com dois vínculos vê as duas turmas');
select teste.ok(teste.mats() = 'M 21,M 22,M geral', 'veterano: materiais das duas');
select teste.como('deslig');
select teste.ok(teste.aulas() = 'A geral', 'desligado só vê o geral');
select teste.como('sem_turma');
select teste.ok(teste.aulas() = 'A geral', 'conta sem vínculo e sem cargo só vê o geral');
select teste.ok(teste.mats() = 'M geral', 'conta sem vínculo: material geral');
select teste.como('col_mkt');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral', 'colaborador (cargo) vê todas as turmas, menos aula oculta');
select teste.como('dir_mkt');
select teste.ok(teste.mats() = 'M 21,M 22,M geral', 'diretor vê todas as turmas');
select teste.como('giovanna');
select teste.ok(teste.mats() = 'M 21,M 22,M geral', 'presidente vê todas as turmas');
select teste.como('admin_painel');
select teste.ok(teste.aulas() like '%A 21%' and teste.aulas() like '%A 22%', 'admin do painel vê todas as turmas');
-- quem edita o Acadêmico continua vendo inclusive a aula oculta (regra "Área vê", PERM-05)
select teste.como('col_acad');
select teste.ok(teste.aulas() = 'A 21,A 22,A 22 oculta,A geral', 'colaborador do Acadêmico vê também a oculta');
select teste.como('m22');
select teste.ok(teste.linhas($$ update public.aulas set titulo = 'x' $$) = 0, 'membro não altera aulas');
select teste.nega($$ insert into public.aulas (titulo) values ('x') $$, 'membro não cria aula');

-- ------------------------------------------------------------
-- Perfis (aba Membros): só a própria turma; cargo vê todos
-- ------------------------------------------------------------
select teste.como('m22');
select teste.ok(teste.perfis() like '%m22%' and teste.perfis() like '%vet%' and teste.perfis() like '%extra%',
  'membro 2026.2 vê a própria turma (inclusive veterano)');
select teste.ok(teste.perfis() not like '%m21%' and teste.perfis() not like '%sem_turma%' and teste.perfis() not like '%deslig%',
  'membro 2026.2 não vê outra turma, desligado nem conta sem turma');
select teste.ok(teste.perfis() like '%giovanna%' and teste.perfis() like '%dir_adm%', 'membro vê a diretoria');
select teste.como('vet');
select teste.ok(teste.perfis() like '%m21%' and teste.perfis() like '%m22%', 'veterano vê as duas turmas');
select teste.como('sem_turma');
select teste.ok(teste.perfis() like '%sem_turma%' and teste.perfis() not like '%m22%', 'sem turma vê a si e a diretoria');
select teste.como('col_mkt');
select teste.ok(teste.nperfis() = 14, 'colaborador vê todos os perfis');
select teste.como('giovanna');
select teste.ok(teste.nperfis() = 14, 'presidente vê todos');
select teste.como('admin_painel');
select teste.ok(teste.nperfis() = 14, 'admin vê todos');
select teste.como('m22');
select teste.ok(teste.linhas($$ update public.profiles set full_name = full_name where id = teste.id('m22') $$) = 1, 'a regra de leitura não quebra a edição do próprio perfil');

-- ------------------------------------------------------------
-- Acessos extras (HIST-04)
-- ------------------------------------------------------------
select teste.como('m22');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('m22'), teste.tur('2026.1'), 'quero') $$, 'membro não se dá acesso');
select teste.como('col_mkt');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('m22'), teste.tur('2026.1'), 'teste') $$, 'colaborador não concede');
select teste.como('dir_mkt');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, motivo) values (teste.id('m22'), 'sem alvo') $$, 'acesso extra sem alvo é recusado', '23514');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, turma_id, aula_id, motivo) values (teste.id('m22'), teste.tur('2026.1'), teste.aula('A 21'), 'dois alvos') $$, 'dois alvos recusados', '23514');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('m22'), teste.tur('2026.1'), '  ') $$, 'motivo em branco recusado', '23514');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, aula_id, motivo) values (teste.id('m22'), teste.aula('A 21'), 'convidado para a aula 21') $$) = 1,
  'qualquer diretor (marketing) concede acesso a uma aula');
select teste.ok((select concedido_por = teste.id('dir_mkt') and concedido_em > now() - interval '1 minute' from public.acessos_extras limit 1), 'quem concedeu e quando vêm do banco');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo, concedido_por, revogado_em) values (teste.id('deslig'), teste.tur('2026.1'), 'carimbo', teste.id('giovanna'), now()) $$) = 1, 'inserção aceita');
select teste.ok((select concedido_por = teste.id('dir_mkt') and revogado_em is null from public.acessos_extras where motivo = 'carimbo'), 'quem concede e a revogação não vêm do navegador');
select teste.como('m22');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral', 'com acesso extra à aula 21, o membro vê essa aula');
select teste.ok(teste.mats() = 'M 22,M geral', '...mas não o material 21');
select teste.ok((select count(*) from public.acessos_extras) = 1, 'a pessoa lê só os acessos dela');
select teste.como('m21');
select teste.ok((select count(*) from public.acessos_extras) = 0, 'outro membro não vê acessos alheios');
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, material_id, motivo, expira_em) values (teste.id('m22'), teste.mat('M 21'), 'material avulso', now() + interval '10 days') $$) = 1,
  'acesso a um material com validade');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('extra'), teste.tur('2026.1'), 'semestre inteiro') $$) = 1, 'acesso a uma turma inteira');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, aula_id, motivo, expira_em) values (teste.id('sem_turma'), teste.aula('A 22'), 'venceu', now() - interval '1 day') $$) = 1, 'acesso já vencido');
select teste.como('m22');
select teste.ok(teste.mats() = 'M 21,M 22,M geral', 'acesso ao material 21 funciona dentro da validade');
select teste.como('extra');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral' and teste.mats() = 'M 21,M 22,M geral', 'acesso à turma inteira libera aulas e materiais dela');
select teste.como('sem_turma');
select teste.ok(teste.aulas() = 'A geral', 'acesso vencido não vale');
-- revogar
select teste.como('giovanna');
select teste.ok(teste.linhas($$ update public.acessos_extras set revogado_em = now() where motivo = 'semestre inteiro' $$) = 1, 'presidente revoga');
select teste.ok((select revogado_por = teste.id('giovanna') from public.acessos_extras where motivo = 'semestre inteiro'), 'quem revogou vem do banco');
select teste.ok(teste.linhas($$ update public.acessos_extras set revogado_em = null, motivo = 'outro', pessoa_id = teste.id('m21') where motivo = 'semestre inteiro' $$) = 1, 'a tentativa não é recusada, só ignorada');
select teste.ok((select revogado_em is not null and motivo = 'semestre inteiro' and pessoa_id = teste.id('extra') from public.acessos_extras where motivo = 'semestre inteiro'), 'não dá para desfazer a revogação nem trocar motivo e pessoa');
select teste.nega($$ delete from public.acessos_extras $$, 'ninguém apaga acesso extra');
select teste.como('extra');
select teste.ok(teste.aulas() = 'A 22,A geral', 'depois de revogado, o acesso à turma inteira some');
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ update public.acessos_extras set revogado_em = now() where aula_id = teste.aula('A 21') $$) = 1, 'diretor revoga o acesso à aula');
select teste.como('m22');
select teste.ok(teste.aulas() = 'A 22,A geral', 'depois de revogado, a aula 21 some');

-- ------------------------------------------------------------
-- Vínculos conta-turma
-- ------------------------------------------------------------
select teste.como('m22');
select teste.nega($$ insert into public.turma_membros (turma_id, pessoa_id) values (teste.tur('2026.1'), teste.id('m22')) $$, 'membro não se liga a turma');
select teste.ok((select count(*) from public.turma_membros) = 1, 'membro lê só o vínculo dele');
select teste.nega($$ select * from public.sugerir_vinculos(teste.tur('2026.2')) $$, 'membro não pede sugestões');
select teste.como('col_mkt');
select teste.nega($$ insert into public.turma_membros (turma_id, pessoa_id) values (teste.tur('2026.2'), teste.id('sem_turma')) $$, 'colaborador de Marketing não liga contas');
select teste.como('col_adm');
select teste.ok((select count(*) from public.sugerir_vinculos(teste.tur('2026.2'))) = 0, 'sem nome parecido, nenhuma sugestão');
reset role;
update public.profiles set full_name = 'Ana de Souza Lima' where id = teste.id('sem_turma');
set role authenticated;
select teste.como('col_adm');
select teste.ok((select aprovado_nome from public.sugerir_vinculos(teste.tur('2026.2')) where pessoa_id = teste.id('sem_turma')) = 'Ana Souza Lima', 'sugere o aprovado pelo nome (sem "de")');
select teste.ok((select semelhanca from public.sugerir_vinculos(teste.tur('2026.2')) limit 1) >= 0.4, 'a sugestão traz a semelhança');
select teste.ok(lida_interno.nome_semelhanca('Cecília de Souza', 'CECILIA SOUZA LIMA') = 0.67, 'nome sem acento e sem de/da: 2 de 3 palavras');
select teste.ok(lida_interno.nome_semelhanca('', 'x') = 0, 'nome vazio não quebra');
select teste.nega($$ insert into public.turma_membros (turma_id, pessoa_id, aprovado_id) values (teste.tur('2026.1'), teste.id('sem_turma'), teste.apr('Ana Souza Lima')) $$,
  'aprovado de outra turma é recusado', '22023');
select teste.ok(teste.linhas($$ insert into public.turma_membros (turma_id, pessoa_id, aprovado_id) values (teste.tur('2026.2'), teste.id('sem_turma'), teste.apr('Ana Souza Lima')) $$) = 1,
  'colaborador do Administrativo liga a conta ao aprovado');
select teste.ok((select vinculado_por = teste.id('col_adm') from public.turma_membros where pessoa_id = teste.id('sem_turma')), 'quem ligou vem do banco');
select teste.nega($$ insert into public.turma_membros (turma_id, pessoa_id) values (teste.tur('2026.2'), teste.id('sem_turma')) $$, 'a mesma pessoa não entra duas vezes na turma', '23505');
select teste.nega($$ insert into public.turma_membros (turma_id, pessoa_id, aprovado_id) values (teste.tur('2026.2'), teste.id('m21'), teste.apr('Ana Souza Lima')) $$, 'o mesmo aprovado não liga a duas contas', '23505');
select teste.ok((select count(*) from public.sugerir_vinculos(teste.tur('2026.2'))) = 0, 'depois de ligado, some das sugestões');
select teste.ok(teste.linhas($$ update public.turma_membros set situacao = 'desligado', turma_id = teste.tur('2026.1'), vinculado_por = teste.id('giovanna') where pessoa_id = teste.id('sem_turma') $$) = 1, 'desligar foi aceito');
select teste.ok((select turma_id = teste.tur('2026.2') and vinculado_por = teste.id('col_adm') and situacao = 'desligado' from public.turma_membros where pessoa_id = teste.id('sem_turma')),
  'dá para desligar, mas turma e carimbo não mudam');
select teste.ok(teste.linhas($$ update public.turma_membros set situacao = 'ativo' where pessoa_id = teste.id('sem_turma') $$) = 1, 'e religar');
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ insert into public.turma_membros (turma_id, pessoa_id) values (teste.tur('2026.1'), teste.id('sem_turma')) $$) = 1, 'qualquer diretor liga conta (veterano: segundo vínculo)');
select teste.como('sem_turma');
select teste.ok(teste.aulas() = 'A 21,A 22,A geral', 'depois do vínculo, a pessoa vê a turma (e o veterano, as duas)');

-- ------------------------------------------------------------
-- Turmas e classificação do conteúdo
-- ------------------------------------------------------------
select teste.como('m22');
select teste.ok((select count(*) from public.turmas) = 2, 'todo logado lê as turmas');
select teste.nega($$ insert into public.turmas (codigo, titulo, inicio, fim) values ('2027.1', 'Turma 2027.1', '2027-01-01', '2027-06-30') $$, 'membro não cria turma');
select teste.como('dir_adm');
select teste.nega($$ insert into public.turmas (codigo, titulo, inicio, fim) values ('2027-1', 'x', '2027-01-01', '2027-06-30') $$, 'código fora do padrão', '23514');
select teste.nega($$ insert into public.turmas (codigo, titulo, inicio, fim) values ('2027.1', 'x', '2027-06-30', '2027-01-01') $$, 'fim antes do início', '23514');
select teste.ok(teste.linhas($$ insert into public.turmas (codigo, titulo, inicio, fim) values ('2027.1', 'Turma 2027.1', '2027-01-01', '2027-06-30') $$) = 1, 'diretor cria a turma 2027.1');
select teste.ok(teste.linhas($$ update public.turmas set situacao = 'em_andamento' where codigo = '2027.1' $$) = 1, 'e a coloca em andamento');
select teste.ok(teste.linhas($$ delete from public.turmas where codigo = '2027.1' $$) = 0, 'diretor não apaga turma');
select teste.como('giovanna');
select teste.nega($$ delete from public.turmas where codigo = '2026.2' $$, 'turma com vínculos não se apaga', '23001');
select teste.ok(teste.linhas($$ delete from public.turmas where codigo = '2027.1' $$) = 1, 'presidente apaga turma vazia');

select teste.como('col_acad');
reset role;
update public.aulas set turma_id = null where titulo = 'A 21';
set role authenticated;
select teste.como('col_mkt');
select teste.ok(public.classificar_conteudo('aula', teste.tur('2026.1'), date '2026-01-01', date '2026-06-30') = 0, 'colaborador de Marketing não classifica (o RLS não deixa)');
select teste.como('col_acad');
select teste.ok(public.classificar_conteudo('aula', teste.tur('2026.1'), date '2026-01-01', date '2026-06-30') = 2, 'Acadêmico classifica por período: as aulas sem turma de jan a jun');
select teste.nega($$ select public.classificar_conteudo('video', teste.tur('2026.1'), date '2026-01-01', date '2026-06-30') $$, 'tipo inválido', '22023');
select teste.nega($$ select public.classificar_conteudo('aula', teste.tur('2026.1'), date '2026-06-30', date '2026-01-01') $$, 'período invertido', '22023');
select teste.como('m21');
select teste.ok(teste.aulas() = 'A 21,A geral', 'membro 2026.1 vê as aulas classificadas na turma dele');
select teste.como('m22');
select teste.ok(teste.aulas() = 'A 22', 'depois de classificar, a aula de março deixa de ser geral para a 2026.2');

-- ------------------------------------------------------------
-- Interruptor: quem muda
-- ------------------------------------------------------------
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ update public.acesso_config set filtro_ativo = false $$) = 0, 'diretor não liga nem desliga o filtro');
select teste.como('m22');
select teste.ok(teste.linhas($$ update public.acesso_config set filtro_ativo = false $$) = 0, 'membro não mexe no filtro');
select teste.nega($$ insert into public.acesso_config (id, filtro_ativo) values (false, true) $$, 'não cria segunda linha');
select teste.como('giovanna');
select teste.ok(teste.linhas($$ update public.acesso_config set filtro_ativo = false $$) = 1, 'presidente desliga (reversão instantânea)');
select teste.ok((select atualizado_por = teste.id('giovanna') from public.acesso_config), 'quem mexeu vem do banco');
select teste.como('sem_turma');
select teste.ok(teste.mats() = 'M 21,M 22,M geral' and teste.nperfis() = 14, 'desligado de novo: volta a ver tudo, como hoje');

-- ------------------------------------------------------------
-- Função manage-users (service role: sem auth.uid) informa quem ligou a conta nova; o navegador não consegue
-- ------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into public.turma_membros (turma_id, pessoa_id, vinculado_por) values (teste.tur('2026.2'), teste.id('col_mkt'), teste.id('giovanna'));
select teste.ok((select vinculado_por = teste.id('giovanna') from public.turma_membros where pessoa_id = teste.id('col_mkt') and turma_id = teste.tur('2026.2')),
  'service role: vinculado_por informado pela função é mantido');
set role authenticated;
select teste.como('dir_mkt');
select teste.ok(teste.linhas($$ insert into public.turma_membros (turma_id, pessoa_id, vinculado_por) values (teste.tur('2026.1'), teste.id('col_adm'), teste.id('giovanna')) $$) = 1, 'diretor liga conta com vinculado_por falso...');
select teste.ok((select vinculado_por = teste.id('dir_mkt') from public.turma_membros where pessoa_id = teste.id('col_adm') and turma_id = teste.tur('2026.1')),
  '...mas o banco grava quem está logado');

-- ------------------------------------------------------------
-- Detecção de regra aberta (variantes), acesso extra repetido e equipe do Ecossistema
-- ------------------------------------------------------------
select teste.ok(lida_interno.politica_aberta('true'), 'aberta: true');
select teste.ok(lida_interno.politica_aberta('(ativo = true)'), 'aberta: ativo = true');
select teste.ok(lida_interno.politica_aberta('(ativo IS TRUE)'), 'aberta: ativo IS TRUE');
select teste.ok(lida_interno.politica_aberta('(id IS NOT NULL)'), 'aberta: id IS NOT NULL');
select teste.ok(lida_interno.politica_aberta('(auth.uid() IS NOT NULL)'), 'aberta: auth.uid() IS NOT NULL');
select teste.ok(lida_interno.politica_aberta('((ativo = true) AND (auth.uid() IS NOT NULL))'), 'aberta: combinação com AND');
select teste.ok(not lida_interno.politica_aberta('(ativo AND lida_interno.ve_conteudo(turma_id, ''aula''::text, id))'), 'não é aberta: depende de turma');
select teste.ok(not lida_interno.politica_aberta('lida_interno.edita_conteudo(''academico''::text)'), 'não é aberta: depende de cargo');
select teste.ok(not lida_interno.politica_aberta('(public.is_admin(auth.uid()))'), 'não é aberta: depende de admin');
select teste.ok(not lida_interno.politica_aberta(null), 'nulo não é aberta');

reset role;
-- o mesmo acesso ativo não pode repetir; revogado libera
insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('sem_turma'), teste.tur('2026.1'), 'primeiro');
set role authenticated;
select teste.como('dir_mkt');
select teste.nega($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('sem_turma'), teste.tur('2026.1'), 'repetido') $$, 'o mesmo acesso ativo não repete', '23505');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('sem_turma'), teste.tur('2026.2'), 'outra turma') $$) = 1, 'outro alvo da mesma pessoa é aceito');
select teste.ok(teste.linhas($$ update public.acessos_extras set revogado_em = now() where pessoa_id = teste.id('sem_turma') and motivo = 'primeiro' $$) = 1, 'revoga o primeiro');
select teste.ok(teste.linhas($$ insert into public.acessos_extras (pessoa_id, turma_id, motivo) values (teste.id('sem_turma'), teste.tur('2026.1'), 'de novo') $$) = 1, 'depois de revogado, pode liberar de novo');

-- equipe do Ecossistema: quem está na mesma equipe vê o nome, mesmo de outra turma e sem cargo
reset role;
update public.acesso_config set filtro_ativo = true;
insert into public.membros_equipe (user_id, equipe_id) values (teste.id('m22'), 1), (teste.id('m21'), 1);
set role authenticated;
select teste.como('m22');
select teste.ok(teste.perfis() like '%m21%', 'filtro ligado: colega de equipe de outra turma continua com nome visível');
select teste.ok(teste.perfis() not like '%deslig%', 'quem não é da turma nem da equipe segue oculto');
reset role;
update public.membros_equipe set ativo = false where user_id = teste.id('m21');
set role authenticated;
select teste.como('m22');
select teste.ok(teste.perfis() not like '%m21%', 'colega inativo na equipe deixa de ser visível');
reset role;
update public.membros_equipe set ativo = true where user_id = teste.id('m21');
update public.membros_equipe set ativo = false where user_id = teste.id('m22');
set role authenticated;
select teste.como('m22');
select teste.ok(teste.perfis() not like '%m21%', 'quem vê, se está inativo na equipe, também não vê o colega');
reset role;
update public.membros_equipe set ativo = null where user_id in (teste.id('m21'), teste.id('m22'));
set role authenticated;
select teste.como('m22');
select teste.ok(teste.perfis() like '%m21%', 'ativo nulo conta como ativo (is not false)');
reset role;
update public.acesso_config set filtro_ativo = false;
set role authenticated;
