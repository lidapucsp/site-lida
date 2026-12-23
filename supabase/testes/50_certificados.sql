-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas e imagens fictícias.
-- AUTO-02: quem emite, quem cadastra assinaturas e fundos, e o que deve ser negado.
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
create function teste.enc(p text) returns uuid language sql stable as
  $$ select id from public.calendario where titulo = p $$ security definer;
create function teste.apr(p text) returns uuid language sql stable as
  $$ select id from public.processo_seletivo_aprovados where nome = p $$ security definer;
grant execute on function teste.enc(text), teste.apr(text), teste.linhas(text), teste.ok(boolean, text),
  teste.nega(text, text, text), teste.como(text), teste.id(text) to anon, authenticated;

insert into teste.pessoas (apelido) values
  ('admin'), ('giovanna'), ('col_acad'), ('dir_adm'), ('col_mkt'), ('membro'), ('admin_painel');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id)
select teste.id(a), c, ar from (values
  ('admin', 'admin', null), ('giovanna', 'presidente', null),
  ('col_acad', 'colaborador', 'academico'), ('dir_adm', 'diretor', 'administrativo'),
  ('col_mkt', 'colaborador', 'marketing')
) v(a, c, ar);

-- Dados de partida (como dono): uma turma publicada e uma oculta, aulas, presenças
delete from public.processos_seletivos;
delete from public.calendario;
insert into public.processos_seletivos (titulo, periodo, exibir_site) values ('Turma 2026.2', '2026.2', true), ('Turma oculta', '2026.2', false);
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, n, o from public.processos_seletivos, (values ('Ana Teste', 1), ('Bia Teste', 2)) v(n, o) where titulo = 'Turma 2026.2';
insert into public.processo_seletivo_aprovados (processo_id, nome, ordem)
  select id, 'Carla Oculta', 1 from public.processos_seletivos where titulo = 'Turma oculta';
insert into public.calendario (titulo, data, categoria, tipo) values
  ('Aula 1', '2026-08-01', 'aula', 'Reunião'), ('Oficina 1', '2026-08-08', 'oficina', 'Reunião'),
  ('Evento 1', '2026-08-15', 'evento', 'Evento');
insert into public.calendario (titulo, data, categoria, tipo, ativo) values ('Aula inativa', '2026-08-22', 'aula', 'Reunião', false);
alter table public.presencas disable trigger presencas_valida;  -- só para criar presença em evento (a regra de certificado também barra)
insert into public.presencas (aprovado_id, calendario_id) values
  (teste.apr('Ana Teste'), teste.enc('Aula 1')), (teste.apr('Ana Teste'), teste.enc('Evento 1')),
  (teste.apr('Carla Oculta'), teste.enc('Aula 1')), (teste.apr('Ana Teste'), teste.enc('Aula inativa'));
alter table public.presencas enable trigger presencas_valida;
insert into public.certificado_assinaturas (nome, cargo, arquivo, padrao, ordem) values
  ('Presidente Fictícia', 'Presidente', 'assinaturas/a1.png', true, 1),
  ('Professora Fictícia', 'Professora coordenadora', 'assinaturas/a2.png', false, 2);
insert into storage.objects (bucket_id, name) values ('certificados', 'assinaturas/a1.png');
create table teste.assin as select id, arquivo from public.certificado_assinaturas;
grant select on teste.assin to authenticated;

-- ------------------------------------------------------------
-- Visitante: nada, só a verificação pública
-- ------------------------------------------------------------
set role anon;
select teste.nega($$ select count(*) from public.certificados $$, 'visitante não lê certificados');
select teste.nega($$ select count(*) from public.certificado_assinaturas $$, 'visitante não lê assinaturas');
select teste.nega($$ select count(*) from public.certificado_fundos $$, 'visitante não lê fundos');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'visitante não emite');
select teste.ok((select count(*) from public.verificar_certificado('NAOEXIST')) = 0, 'visitante verifica código inexistente: nada');
select teste.nega($$ select count(*) from storage.objects $$, 'visitante não lê arquivos');
reset role;
set role authenticated;

-- ------------------------------------------------------------
-- Sem cargo, e cargo que só vê (Marketing): não emitem nem leem
-- ------------------------------------------------------------
select teste.como('membro');
select teste.ok((select count(*) from public.certificado_assinaturas) = 0, 'membro sem cargo não vê assinaturas');
select teste.ok((select count(*) from storage.objects) = 0, 'membro sem cargo não vê arquivos do bucket');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'membro sem cargo não emite');
select teste.como('col_mkt');
select teste.ok((select count(*) from public.certificado_assinaturas) = 0, 'marketing não vê assinaturas');
select teste.ok((select count(*) from public.certificados) = 0, 'marketing não vê registros');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'marketing não emite');
select teste.ok((select count(*) from storage.objects) = 0, 'marketing não lê arquivos do bucket');

-- ------------------------------------------------------------
-- Acadêmico e Administrativo: emitem e leem, mas não cadastram
-- ------------------------------------------------------------
select teste.como('col_acad');
select teste.ok((select count(*) from public.certificado_assinaturas) = 2, 'acadêmico vê as assinaturas');
select teste.ok((select count(*) from storage.objects) = 1, 'acadêmico lê arquivos do bucket');
select teste.ok((select count(*) from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'Texto {nome}', array[(select id from teste.assin where arquivo like '%a1.png')])) = 1, 'acadêmico emite para quem estava presente');
select teste.ok((select count(*) from public.certificados where nome = 'Ana Teste' and atividade = 'Aula 1' and horas = 2.0
                   and data_atividade = '2026-08-01' and codigo ~ '^[A-Z2-9]{8}$' and emitido_por = teste.id('col_acad')
                   and assinaturas = 'Presidente Fictícia (Presidente)') = 1,
  'registro com nome, atividade, data, horas, código, emissor e assinaturas vindos do banco');
select teste.ok((select count(*) from public.verificar_certificado((select lower(codigo) from public.certificados limit 1))) = 1, 'verificação aceita o código em minúsculas');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'não emite de novo sem pedir reemissão', '22023');
select teste.ok((select count(*) from public.certificados) = 1, 'a recusa não deixou registro');
select teste.ok((select count(*) from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste'), teste.apr('Ana Teste')], 3.5, 'Outro', '{}', true)) = 1, 'pessoa repetida na lista sai uma vez; com p_reemitir = true reemite');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x', '{}', false) $$, 'p_reemitir false explícito também recusa', '22023');
select teste.ok((select count(distinct codigo) from public.certificados) = 2, 'cada emissão tem código próprio');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Bia Teste')], 2, 'x') $$, 'não emite para quem não estava presente', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste'), teste.apr('Bia Teste')], 2, 'x') $$, 'lote com alguém já emitido ou ausente é recusado inteiro', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula inativa'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'não emite para atividade inativa', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Evento 1'), array[teste.apr('Ana Teste')], 2, 'x') $$, 'não emite para evento (só aula ou oficina)', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Carla Oculta')], 2, 'x') $$, 'acadêmico não emite para turma não publicada', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 0, 'x') $$, 'horas zero', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 201, 'x') $$, 'horas demais', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, '   ') $$, 'texto vazio', '22023');
select teste.nega($$ select * from public.emitir_certificados(teste.enc('Aula 1'), array[]::uuid[], 2, 'x') $$, 'lista vazia', '22023');
select teste.nega($$ insert into public.certificados (codigo, nome, atividade, data_atividade, horas, texto) values ('ABCDEFGH', 'x', 'y', '2026-08-01', 1, 'z') $$, 'não insere certificado direto');
select teste.ok(teste.linhas($$ update public.certificados set horas = 99 $$) = -1, 'não altera certificado');
select teste.ok(teste.linhas($$ delete from public.certificados $$) = -1, 'não apaga certificado');
select teste.nega($$ insert into public.certificado_assinaturas (nome, cargo, arquivo) values ('x', 'y', 'assinaturas/x.png') $$, 'acadêmico não cadastra assinatura');
select teste.ok(teste.linhas($$ delete from public.certificado_assinaturas $$) = 0, 'acadêmico não remove assinatura');
select teste.ok(teste.linhas($$ update public.certificado_assinaturas set nome = 'x' $$) = 0, 'acadêmico não altera assinatura');
select teste.nega($$ insert into public.certificado_fundos (nome, arquivo) values ('x', 'fundos/x.png') $$, 'acadêmico não cadastra fundo');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('certificados', 'assinaturas/novo.png') $$, 'acadêmico não envia arquivo');
select teste.ok(teste.linhas($$ delete from storage.objects $$) = 0, 'acadêmico não apaga arquivo');
select teste.como('dir_adm');
select teste.ok((select count(*) from public.certificados) = 2, 'administrativo vê os registros');
select teste.ok((select count(*) from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Ana Teste')], 2, 'x', '{}', true)) = 1, 'administrativo emite');

-- ------------------------------------------------------------
-- Presidente, admin e is_admin: cadastram e removem
-- ------------------------------------------------------------
select teste.como('giovanna');
select teste.ok((select count(*) from public.emitir_certificados(teste.enc('Aula 1'), array[teste.apr('Carla Oculta')], 2, 'x')) = 1, 'presidente emite até para turma não publicada');
select teste.ok(teste.linhas($$ insert into public.certificado_assinaturas (nome, cargo, arquivo, padrao) values ('Nova Fictícia', 'Cargo', 'assinaturas/n1.png', false) $$) = 1, 'presidente cadastra assinatura');
select teste.nega($$ insert into public.certificado_assinaturas (nome, cargo, arquivo) values ('x', 'y', '../fora/x.png') $$, 'caminho do arquivo fora de assinaturas/', '23514');
select teste.nega($$ insert into public.certificado_assinaturas (nome, cargo, arquivo, criado_por) values ('x', 'y', 'assinaturas/q.png', null) $$, 'cliente não escolhe quem criou');
select teste.ok(teste.linhas($$ update public.certificado_assinaturas set nome = 'Renomeada', padrao = true where arquivo = 'assinaturas/n1.png' $$) = 1, 'presidente altera nome e padrão');
select teste.nega($$ update public.certificado_assinaturas set arquivo = 'assinaturas/outro.png' where arquivo = 'assinaturas/n1.png' $$, 'presidente não troca o caminho do arquivo');
select teste.ok(teste.linhas($$ delete from public.certificado_assinaturas where arquivo = 'assinaturas/n1.png' $$) = 1, 'presidente remove assinatura');
select teste.ok(teste.linhas($$ insert into public.certificado_fundos (nome, arquivo) values ('Fundo Fictício', 'fundos/f1.png') $$) = 1, 'presidente cadastra fundo');
select teste.ok(teste.linhas($$ insert into storage.objects (bucket_id, name) values ('certificados', 'fundos/f1.png') $$) = 1, 'presidente envia arquivo');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('certificados', 'solto.png') $$, 'arquivo fora de assinaturas/ e fundos/');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('publico', 'fundos/x.png') $$, 'só vale para o bucket certificados');
select teste.ok(teste.linhas($$ delete from storage.objects where name = 'fundos/f1.png' $$) = 1, 'presidente apaga arquivo');
select teste.como('admin');
select teste.ok(teste.linhas($$ insert into public.certificado_fundos (nome, arquivo) values ('Fundo 2', 'fundos/f2.jpg') $$) = 1, 'admin (cargo) cadastra fundo');
select teste.como('admin_painel');
select teste.ok(teste.linhas($$ delete from public.certificado_fundos $$) = 2, 'is_admin remove fundos');
select teste.ok((select count(*) from public.certificados) = 4, 'is_admin vê os registros');
reset role;

-- registro continua depois de apagar a aula (cópia do nome e da atividade)
delete from public.calendario where titulo = 'Aula 1';
select teste.ok((select count(*) from public.certificados where atividade = 'Aula 1' and calendario_id is null) = 4, 'registro sobrevive à aula apagada');
