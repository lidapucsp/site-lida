-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar-seg04.sh). Pessoas fictícias.
-- SEG-04: contadores, moderação, carimbo de autoria, entrega só em tarefa atribuída. Inclui o que deve ser negado.
\set QUIET on
create schema teste;
create table teste.pessoas (apelido text primary key, id uuid not null default gen_random_uuid());
create sequence teste.passou;
grant usage on schema teste to anon, authenticated;
grant select on teste.pessoas to anon, authenticated;
grant usage on sequence teste.passou to anon, authenticated;
create function teste.id(p text) returns uuid language sql stable as $$ select id from teste.pessoas where apelido = p $$;
create function teste.como(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', teste.id(p)::text, false)::text $$;
create function teste.ok(p_condicao boolean, p_nome text) returns void language plpgsql as $$
begin
  if p_condicao is not true then raise exception 'FALHOU: %', p_nome; end if;
  perform nextval('teste.passou');
end $$;
create function teste.nega(p_sql text, p_nome text, p_codigo text default '42501') returns void language plpgsql as $$
declare v_codigo text; v_msg text;
begin
  begin execute p_sql; exception when others then v_codigo := sqlstate; v_msg := sqlerrm; end;
  if v_codigo is null then raise exception 'FALHOU (deveria negar): %', p_nome; end if;
  if v_codigo <> p_codigo then raise exception 'FALHOU: % (erro % em vez de %: %)', p_nome, v_codigo, p_codigo, v_msg; end if;
  perform nextval('teste.passou');
end $$;
-- linhas que o comando mexeu; recusa vira -1
create function teste.linhas(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin execute p_sql; get diagnostics n = row_count; return n;
exception when insufficient_privilege then return -1; end $$;
grant execute on all functions in schema teste to anon, authenticated;

insert into teste.pessoas (apelido) values ('admin'), ('ana'), ('bia'), ('caio'), ('de_fora');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, username, avatar_url, is_admin)
  select id, case apelido when 'caio' then null else initcap(apelido) end, apelido, 'https://x/' || apelido || '.png', apelido = 'admin' from teste.pessoas;
insert into public.membros_equipe select teste.id(p), '11111111-1111-1111-1111-111111111111' from unnest(array['ana','bia','caio']) p;
-- tarefas: uma da Ana e uma da Bia, as duas na equipe 1
insert into public.tarefas_ecossistema (id, titulo, equipe_id, atribuido_para) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'da ana', '11111111-1111-1111-1111-111111111111', teste.id('ana')),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'da bia', '11111111-1111-1111-1111-111111111111', teste.id('bia'));
insert into public.forum_posts (id, titulo, autor_id, autor_nome)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'post da ana', teste.id('ana'), 'Ana');

-- ---------- ANTES da migration: o bug dos contadores existe ----------
set role authenticated;
select teste.como('bia');
insert into public.forum_curtidas (post_id, usuario_id) values ('bbbbbbbb-0000-0000-0000-000000000001', teste.id('bia'));
select teste.ok((select total_curtidas from public.forum_posts) = 0, 'ANTES: curtida de outra pessoa não sobe o contador (bug reproduzido)');
reset role;
\ir ../migrations/20261224000000_seg04_defeitos_menores.sql
\ir ../migrations/20261224000000_seg04_defeitos_menores.sql
select teste.ok((select total_curtidas from public.forum_posts) = 1, 'migration corrige contadores já defasados');
select teste.ok((select count(*) from public.forum_curtidas) = 1, 'curtida existente preservada');

-- ---------- 1) contadores ----------
set role authenticated;
select teste.como('caio');
insert into public.forum_curtidas (post_id, usuario_id) values ('bbbbbbbb-0000-0000-0000-000000000001', teste.id('caio'));
select teste.ok((select total_curtidas from public.forum_posts) = 2, 'curtida de outra pessoa sobe o contador (sem contar em dobro)');
insert into public.forum_comentarios (id, post_id, conteudo, autor_id, autor_nome)
  values ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'oi', teste.id('caio'), 'x');
select teste.ok((select total_comentarios from public.forum_posts) = 1, 'comentário de outra pessoa sobe o contador de comentários');
insert into public.forum_curtidas (comentario_id, usuario_id) values ('cccccccc-0000-0000-0000-000000000001', teste.id('caio'));
select teste.ok((select total_curtidas from public.forum_comentarios) = 1, 'curtida em comentário sobe o contador do comentário');
delete from public.forum_curtidas where usuario_id = teste.id('caio') and post_id is not null;
select teste.ok((select total_curtidas from public.forum_posts) = 1, 'descurtir desce o contador');
select teste.como('ana');
select teste.nega($q$update public.forum_posts set total_curtidas = 99$q$, 'autor não infla o próprio contador');
select teste.nega($q$update public.forum_posts set fixado = true$q$, 'autor não fixa o próprio post');

-- ---------- 3) autoria carimbada ----------
select teste.como('ana');
insert into public.forum_posts (id, titulo, autor_id, autor_nome, autor_avatar, created_at)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'falso', teste.id('ana'), 'Presidente', 'https://evil/x.png', '2020-01-01');
select teste.ok((select autor_nome from public.forum_posts where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'Ana', 'fórum: nome falso ignorado');
select teste.ok((select autor_avatar from public.forum_posts where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'https://x/ana.png', 'fórum: avatar falso ignorado');
select teste.ok((select created_at from public.forum_posts where id = 'bbbbbbbb-0000-0000-0000-000000000002') > now() - interval '1 minute', 'fórum: data falsa ignorada');
select teste.nega($q$insert into public.forum_posts (titulo, autor_id, autor_nome) values ('x', teste.id('bia'), 'Bia')$q$, 'fórum: não cria post em nome de outra pessoa');
select teste.nega($q$update public.forum_posts set autor_nome = 'Outra' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'fórum: não troca o nome depois');
select teste.nega($q$update public.forum_posts set autor_avatar = 'x' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'fórum: não troca o avatar depois');
select teste.nega($q$update public.forum_posts set created_at = '2020-01-01' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'fórum: não troca a data depois');
select teste.ok(teste.linhas($q$update public.forum_posts set titulo = 'editado' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$) = 1, 'fórum: autor continua editando o próprio texto');
select teste.como('caio');   -- sem full_name: cai no username
insert into public.forum_comentarios (id, post_id, conteudo, autor_id, autor_nome, created_at)
  values ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'oi2', teste.id('caio'), 'Admin', '2000-01-01');
select teste.ok((select autor_nome from public.forum_comentarios where id = 'cccccccc-0000-0000-0000-000000000002') = 'caio', 'comentário: nome vem do perfil (username se não há nome)');
select teste.ok((select created_at from public.forum_comentarios where id = 'cccccccc-0000-0000-0000-000000000002') > now() - interval '1 minute', 'comentário: data falsa ignorada');
-- chat
select teste.como('ana');
insert into public.chat_mensagens (id, equipe_id, autor_id, autor_nome, autor_avatar, mensagem, created_at)
  values ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', teste.id('ana'), 'Diretoria', 'https://evil', 'oi', '2001-01-01');
select teste.ok((select autor_nome from public.chat_mensagens) = 'Ana' and (select autor_avatar from public.chat_mensagens) = 'https://x/ana.png', 'chat: nome e avatar carimbados');
select teste.ok((select created_at from public.chat_mensagens) > now() - interval '1 minute', 'chat: data falsa ignorada');
select teste.nega($q$update public.chat_mensagens set autor_nome = 'Outro'$q$, 'chat: não troca o nome na edição');
select teste.nega($q$update public.chat_mensagens set created_at = '2001-01-01'$q$, 'chat: não troca a data na edição');
select teste.nega($q$update public.chat_mensagens set equipe_id = gen_random_uuid()$q$, 'chat: não muda de equipe');
select teste.ok(teste.linhas($q$update public.chat_mensagens set mensagem = 'oi!', editada = true$q$) = 1, 'chat: editar o texto continua funcionando');
select teste.como('de_fora');
select teste.nega($q$insert into public.chat_mensagens (equipe_id, autor_id, autor_nome, mensagem) values ('11111111-1111-1111-1111-111111111111', teste.id('de_fora'), 'x', 'oi')$q$, 'chat: quem não é da equipe continua sem enviar');

-- ---------- 2) moderação ----------
reset role;
-- o autor enxerga o próprio conteúdo desativado (como se a regra de leitura deixasse), para o gatilho ser o que barra
create policy "autor ve o proprio" on public.forum_posts for select to authenticated using (autor_id = auth.uid());
create policy "autor ve coment" on public.forum_comentarios for select to authenticated using (autor_id = auth.uid());
update public.forum_posts set ativo = false where id = 'bbbbbbbb-0000-0000-0000-000000000002';
set role authenticated; select teste.como('ana');
select teste.nega($q$update public.forum_posts set ativo = true where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'moderado: autor não reativa o post');
select teste.nega($q$update public.forum_posts set titulo = 'ressuscitado' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'moderado: autor não edita o post desativado');
select teste.como('admin');
select teste.ok(teste.linhas($q$update public.forum_posts set ativo = true where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$) = 1, 'admin reativa');
select teste.como('ana');
select teste.ok(teste.linhas($q$update public.forum_posts set ativo = false where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$) = 1, 'autor ainda pode apagar (desativar) o que está ativo');
-- comentário desativado
select teste.como('admin');
update public.forum_comentarios set ativo = false where id = 'cccccccc-0000-0000-0000-000000000002';
select teste.ok((select total_comentarios from public.forum_posts where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 1, 'comentário desativado sai da contagem');
select teste.como('caio');
select teste.nega($q$update public.forum_comentarios set ativo = true where id = 'cccccccc-0000-0000-0000-000000000002'$q$, 'moderado: autor não reativa o comentário');

-- ---------- 4) entregas ----------
select teste.como('ana');
insert into public.entregas (tarefa_id, membro_id, descricao, avaliacao, created_at)
  values ('aaaaaaaa-0000-0000-0000-000000000001', teste.id('ana'), 'minha', 'pendente', '2001-01-01');
select teste.ok((select created_at from public.entregas) > now() - interval '1 minute', 'entrega: data falsa ignorada');
select teste.nega($q$insert into public.entregas (tarefa_id, membro_id, descricao) values ('aaaaaaaa-0000-0000-0000-000000000002', teste.id('ana'), 'na tarefa da bia')$q$, 'entrega: tarefa de outra pessoa da mesma equipe é negada');
select teste.nega($q$insert into public.entregas (tarefa_id, membro_id, descricao) values ('aaaaaaaa-0000-0000-0000-000000000001', teste.id('bia'), 'em nome da bia')$q$, 'entrega: em nome de outra pessoa continua negada');
select teste.nega($q$insert into public.entregas (tarefa_id, membro_id, avaliacao) values ('aaaaaaaa-0000-0000-0000-000000000001', teste.id('ana'), 'aprovada')$q$, 'entrega: continua sem nascer aprovada');
select teste.como('de_fora');
select teste.nega($q$insert into public.entregas (tarefa_id, membro_id) values ('aaaaaaaa-0000-0000-0000-000000000001', teste.id('de_fora'))$q$, 'entrega: quem não vê a tarefa continua negado');
reset role;

-- ---------- 5) realtime ----------
select teste.ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_mensagens'), 'chat_mensagens está no Realtime');
select teste.ok(not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('forum_posts', 'entregas')), 'só o chat entrou no Realtime');

-- ---------- service role / SQL Editor continuam livres ----------
insert into public.forum_posts (titulo, autor_id, autor_nome, created_at) values ('importado', teste.id('ana'), 'Nome Antigo', '2019-05-05');
select teste.ok((select autor_nome from public.forum_posts where titulo = 'importado') = 'Nome Antigo', 'SQL Editor/service role não são carimbados');
