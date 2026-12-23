-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- MAIL-03: predefinições de e-mail e regras do bucket das fotos. Inclui o que deve ser negado.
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
grant execute on function teste.ok(boolean, text), teste.nega(text, text, text), teste.como(text), teste.id(text)
  to anon, authenticated;

insert into teste.pessoas (apelido) values ('admin_painel'), ('presidente'), ('diretor'), ('membro');
insert into auth.users select id from teste.pessoas;
insert into public.profiles (id, full_name, is_admin)
  select id, apelido, apelido = 'admin_painel' from teste.pessoas;
insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values
  (teste.id('presidente'), 'presidente', null), (teste.id('diretor'), 'diretor', 'administrativo');

-- Visitante: nada
set role anon;
select teste.nega($$ select count(*) from public.modelos_email_predefinicoes $$, 'visitante não lê predefinições');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome) values ('aula', 'x') $$, 'visitante não grava');
reset role;

-- Quem envia comunicados (admin e presidente) cria, lê, altera e apaga
set role authenticated;
select teste.como('admin_painel');
insert into public.modelos_email_predefinicoes (modelo, nome, campos, assunto)
  values ('aula', 'Prévia da aula 1', '{"tema_aula":"IA e Direito","destaques":"A\nB"}', 'Assunto de exemplo');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 1, 'admin cria e lê');
select teste.ok((select criado_por from public.modelos_email_predefinicoes) = teste.id('admin_painel'), 'criado_por é quem criou (padrão)');

select teste.como('presidente');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 1, 'presidente lê a predefinição do admin (compartilhada)');
insert into public.modelos_email_predefinicoes (modelo, nome, campos) values ('aula', 'Cópia de Prévia da aula 1', '{"tema_aula":"IA e Direito"}');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 2, 'presidente cria');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome, criado_por) values ('aula', 'x', teste.id('admin_painel')) $$,
  'não dá para criar em nome de outra pessoa');
update public.modelos_email_predefinicoes set nome = 'Renomeada', criado_por = teste.id('presidente'), criado_em = '2000-01-01'
  where nome like 'Prévia%';
select teste.ok((select criado_por from public.modelos_email_predefinicoes where nome = 'Renomeada') = teste.id('admin_painel'), 'criado_por não muda ao alterar');
select teste.ok((select criado_em from public.modelos_email_predefinicoes where nome = 'Renomeada') > '2001-01-01', 'criado_em não muda ao alterar');
select teste.ok((select atualizado_em >= criado_em from public.modelos_email_predefinicoes where nome = 'Renomeada'), 'atualizado_em é do servidor');

-- Validações do banco
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome) values ('aula', '   ') $$, 'nome em branco', '23514');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome) values ('aula', repeat('a', 81)) $$, 'nome grande demais', '23514');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome, campos) values ('aula', 'x', '[1]') $$, 'campos precisa ser objeto', '23514');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome, campos) values ('aula', 'x', jsonb_build_object('a', repeat('z', 31000))) $$, 'campos grande demais', '23514');

-- Diretor e membro não veem nem mexem em nada
select teste.como('diretor');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 0, 'diretor não vê predefinições');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome) values ('aula', 'x') $$, 'diretor não cria');
update public.modelos_email_predefinicoes set nome = 'hack';
delete from public.modelos_email_predefinicoes;
select teste.como('membro');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 0, 'membro não vê predefinições');
select teste.nega($$ insert into public.modelos_email_predefinicoes (modelo, nome) values ('aula', 'x') $$, 'membro não cria');
reset role;
select teste.ok((select count(*) from public.modelos_email_predefinicoes where nome = 'hack') = 0, 'diretor/membro não alteraram nada');
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 2, 'diretor/membro não apagaram nada');

-- Apagar: quem envia comunicados
set role authenticated;
select teste.como('presidente');
delete from public.modelos_email_predefinicoes where nome like 'Cópia%';
select teste.ok((select count(*) from public.modelos_email_predefinicoes) = 1, 'presidente apaga');
reset role;

-- Bucket das fotos (só no Storage simulado)
select teste.ok((select public and file_size_limit = 2097152 and allowed_mime_types = array['image/png','image/jpeg']
                 from storage.buckets where id = 'email-imagens'), 'bucket público, 2 MB, PNG e JPG');
insert into storage.buckets (id, name) values ('outro', 'outro');
set role authenticated;
select teste.como('admin_painel');
insert into storage.objects (bucket_id, name) values ('email-imagens', 'fotos/a.jpg');
select teste.ok((select count(*) from storage.objects where bucket_id = 'email-imagens') = 1, 'admin envia e lista foto');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('email-imagens', 'outra-pasta/a.jpg') $$, 'só na pasta fotos/');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('outro', 'fotos/a.jpg') $$, 'outro bucket não é liberado por esta regra');
select teste.como('presidente');
insert into storage.objects (bucket_id, name) values ('email-imagens', 'fotos/b.png');
delete from storage.objects where name = 'fotos/b.png';
select teste.ok((select count(*) from storage.objects where bucket_id = 'email-imagens') = 1, 'presidente envia e apaga');
select teste.como('diretor');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('email-imagens', 'fotos/c.jpg') $$, 'diretor não envia foto');
select teste.ok((select count(*) from storage.objects where bucket_id = 'email-imagens') = 0, 'diretor não lista as fotos');
delete from storage.objects where bucket_id = 'email-imagens';
select teste.como('membro');
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('email-imagens', 'fotos/d.jpg') $$, 'membro não envia foto');
set role anon;
select teste.nega($$ insert into storage.objects (bucket_id, name) values ('email-imagens', 'fotos/e.jpg') $$, 'visitante não envia foto');
reset role;
select teste.ok((select count(*) from storage.objects where bucket_id = 'email-imagens') = 1, 'diretor/membro/visitante não apagaram a foto');

-- limpeza (os arquivos de teste não devem impedir a reversão)
delete from storage.objects where bucket_id in ('email-imagens', 'outro');
delete from storage.buckets where id = 'outro';
