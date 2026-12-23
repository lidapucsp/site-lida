-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- HIST-02: historico_turmas() e historico_pessoas() repetem a regra de visibilidade da HIST-03 e não vazam nomes nem contagens.
\set QUIET on

create schema teste;
create table teste.pessoas (apelido text primary key, id uuid not null default gen_random_uuid());
create sequence teste.passou;
grant usage on schema teste to anon, authenticated;
grant select on teste.pessoas to anon, authenticated;
grant usage on sequence teste.passou to anon, authenticated;

create function teste.id(p text) returns uuid language sql stable as $$ select id from teste.pessoas where apelido = p $$;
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
  begin execute p_sql; exception when others then v_codigo := sqlstate; v_msg := sqlerrm; end;
  if v_codigo is null then raise exception 'FALHOU (deveria negar): %', p_nome; end if;
  if v_codigo <> p_codigo then raise exception 'FALHOU: % (erro % em vez de %: %)', p_nome, v_codigo, p_codigo, v_msg; end if;
  perform nextval('teste.passou');
end $$;
create function teste.tur(p text) returns uuid language sql stable security definer as $$ select id from public.turmas where codigo = p $$;
-- só as turmas 2030.x deste teste, vistas pela pessoa logada: "2030.1:t" = pasta aberta e pessoas visíveis
create function teste.pastas() returns text language sql stable as $$
  select coalesce(string_agg(t.codigo || ':' || case when h.ve_pessoas then 't' else 'f' end, ',' order by t.codigo), '')
  from public.historico_turmas() h join public.turmas t on t.id = h.turma_id where t.codigo like '2030.%' $$;
-- membros (apelidos) de uma turma, como a pessoa logada recebe
create function teste.membros(p text) returns text language sql stable as $$
  select coalesce(string_agg(p2.apelido, ',' order by p2.apelido), '')
  from public.historico_pessoas() h join teste.pessoas p2 on p2.id = h.pessoa_id
  where h.papel = 'membro' and h.turma_id = teste.tur(p) $$;
-- diretoria (apelidos) que a pessoa logada recebe, só entre as deste teste
create function teste.diretoria() returns text language sql stable as $$
  select coalesce(string_agg(p2.apelido, ',' order by p2.apelido), '')
  from public.historico_pessoas() h join teste.pessoas p2 on p2.id = h.pessoa_id where h.papel = 'diretoria' $$;
grant execute on function teste.tur(text), teste.pastas(), teste.membros(text), teste.diretoria(),
  teste.ok(boolean, text), teste.nega(text, text, text), teste.como(text), teste.id(text) to anon, authenticated;

insert into teste.pessoas (apelido) values
  ('pres'), ('dir'), ('dir_vinc'), ('m1'), ('m2'), ('n1'), ('vet'), ('deslig'), ('ext'), ('ext_venc'), ('sem'), ('painel');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin) select id, apelido, apelido = 'painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values ('pres', 'presidente', null), ('dir', 'diretor', 'marketing'), ('dir_vinc', 'diretor', 'academico')) v(a, c, ar);

-- duas turmas fictícias de 2030 (a mais nova é 2030.2)
insert into public.turmas (codigo, titulo, inicio, fim, situacao) values
  ('2030.1', 'Turma 2030.1', date '2030-01-01', date '2030-06-30', 'encerrada'),
  ('2030.2', 'Turma 2030.2', date '2030-07-01', date '2030-12-31', 'em_andamento');
insert into public.turma_membros (turma_id, pessoa_id, situacao)
select teste.tur(t), teste.id(p), s from (values
  ('2030.1', 'm1', 'ativo'), ('2030.1', 'm2', 'ativo'), ('2030.1', 'vet', 'ativo'), ('2030.1', 'deslig', 'desligado'),
  ('2030.1', 'dir_vinc', 'ativo'), ('2030.2', 'n1', 'ativo'), ('2030.2', 'vet', 'ativo')
) v(t, p, s);
insert into public.acessos_extras (pessoa_id, turma_id, motivo) values
  (teste.id('ext'), teste.tur('2030.1'), 'convidado para a turma antiga');
insert into public.acessos_extras (pessoa_id, turma_id, motivo, expira_em) values
  (teste.id('ext_venc'), teste.tur('2030.1'), 'acesso que já venceu', now() - interval '1 day');
grant select on all tables in schema public to authenticated;

set role anon;
select teste.nega($$ select * from public.historico_turmas() $$, 'visitante não chama historico_turmas');
select teste.nega($$ select * from public.historico_pessoas() $$, 'visitante não chama historico_pessoas');
reset role;
set role authenticated;

-- ---------- filtro DESLIGADO: como hoje, todo logado vê tudo ----------
reset role;
update public.acesso_config set filtro_ativo = false;
set role authenticated;
select teste.como('sem');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'filtro desligado: todas as pastas e as pessoas (como hoje)');
select teste.ok(teste.membros('2030.1') = 'm1,m2,vet', 'filtro desligado: membros da 2030.1 (sem desligado e sem quem tem cargo)');

-- ---------- filtro LIGADO ----------
reset role;
update public.acesso_config set filtro_ativo = true;
set role authenticated;

select teste.como('m1');
select teste.ok(teste.pastas() = '2030.1:t', 'membro 2030.1: só a pasta dele');
select teste.ok(teste.membros('2030.1') = 'm1,m2,vet', 'membro 2030.1: colegas ativos (sem desligado, sem diretoria)');
select teste.ok(teste.membros('2030.2') = '', 'membro 2030.1: não recebe ninguém da 2030.2');
select teste.ok(teste.diretoria() like '%dir%' and teste.diretoria() like '%pres%', 'membro vê a diretoria (como nos perfis)');
select teste.ok(not exists (select 1 from public.historico_pessoas() h where h.pessoa_id = teste.id('n1')), 'nome de outra turma não vaza');
select teste.como('n1');
select teste.ok(teste.pastas() = '2030.2:t', 'membro 2030.2: só a pasta dele');
select teste.ok(teste.membros('2030.2') = 'n1,vet', 'membro 2030.2: colegas');
select teste.ok(teste.membros('2030.1') = '', 'membro 2030.2 não vê a turma antiga');
select teste.como('vet');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'veterano: as duas pastas');
select teste.ok(teste.membros('2030.1') = 'm1,m2,vet' and teste.membros('2030.2') = 'n1,vet', 'veterano: colegas das duas');
select teste.como('deslig');
select teste.ok(teste.pastas() = '', 'desligado: nenhuma pasta');
select teste.ok(not exists (select 1 from public.historico_pessoas() where papel = 'membro'), 'desligado: nenhum membro');
select teste.ok(teste.diretoria() like '%pres%', 'desligado ainda vê a diretoria (como nos perfis)');
select teste.como('sem');
select teste.ok(teste.pastas() = '', 'sem vínculo e sem cargo: nenhuma pasta');
select teste.ok(not exists (select 1 from public.historico_pessoas() where papel = 'membro'), 'sem vínculo: nenhum membro');
-- acesso extra à turma inteira: vê a pasta, mas NÃO os nomes nem a contagem
select teste.como('ext');
select teste.ok(teste.pastas() = '2030.1:f', 'acesso extra à turma: pasta aberta, sem ver as pessoas');
select teste.ok(not exists (select 1 from public.historico_pessoas() where papel = 'membro'), 'acesso extra não revela nomes de membros');
select teste.como('ext_venc');
select teste.ok(teste.pastas() = '', 'acesso extra vencido não abre a pasta');
-- acesso extra revogado
reset role;
update public.acessos_extras set revogado_em = now() where pessoa_id = teste.id('ext');
set role authenticated;
select teste.como('ext');
select teste.ok(teste.pastas() = '', 'acesso extra revogado fecha a pasta');
-- quem tem cargo, presidente e admin do painel veem todas
select teste.como('dir');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'diretor: todas as pastas e as pessoas');
select teste.ok(teste.membros('2030.1') = 'm1,m2,vet' and teste.membros('2030.2') = 'n1,vet', 'diretor: todos os membros');
select teste.como('pres');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'presidente: todas as pastas');
select teste.como('painel');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'admin do painel: todas as pastas');
-- quem tem cargo e também vínculo aparece como diretoria, não como membro (sem contar duas vezes)
select teste.ok(teste.membros('2030.1') = 'm1,m2,vet' and teste.diretoria() like '%dir_vinc%', 'cargo com vínculo conta só como diretoria');
-- o filtro desligado de novo: volta ao comportamento de hoje
reset role;
update public.acesso_config set filtro_ativo = false;
set role authenticated;
select teste.como('deslig');
select teste.ok(teste.pastas() = '2030.1:t,2030.2:t', 'reverter o interruptor devolve tudo (como hoje)');
reset role;
