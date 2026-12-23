-- SÓ PARA TESTE LOCAL (rodar com supabase/testes/rodar.sh). Pessoas fictícias.
-- MAIL-02: quem lê o log de envios de e-mail. Inclui o que deve ser negado.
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

-- como dono: um envio de exemplo (a função send-email grava como service_role)
insert into public.envios_email (enviado_por, modelo, assunto, conteudo_hash, destinatarios, total)
values (teste.id('presidente'), 'comunicado', 'Teste', repeat('a', 64), '[{"e":"a@exemplo.test"}]', 1);

select teste.ok((select count(*) from public.envios_email) = 1, 'linha existe (dono)');
select teste.ok(exists(select 1 from pg_policies where tablename='envios_email'), 'politica existe');
-- Visitante: nada
set role anon;
select teste.nega($$ select count(*) from public.envios_email $$, 'visitante não lê o log');
select teste.nega($$ insert into public.envios_email (modelo, assunto, conteudo_hash, total) values ('x', 'y', repeat('a', 64), 0) $$, 'visitante não grava');
reset role;

-- Logado
set role authenticated;
select teste.como('admin_painel');
select teste.ok((select count(*) from public.envios_email) = 1, 'admin do painel lê o log');
select teste.como('presidente');
select teste.ok((select count(*) from public.envios_email) = 1, 'presidente lê o log');
select teste.como('diretor');
select teste.ok((select count(*) from public.envios_email) = 0, 'diretor não vê nada no log');
select teste.como('membro');
select teste.ok((select count(*) from public.envios_email) = 0, 'membro não vê nada no log');

-- Ninguém grava, altera ou apaga pelo navegador (nem admin nem presidente)
select teste.como('presidente');
select teste.nega($$ insert into public.envios_email (modelo, assunto, conteudo_hash, total) values ('x', 'y', repeat('a', 64), 0) $$, 'presidente não grava pelo navegador');
select teste.nega($$ update public.envios_email set enviados = 1 $$, 'presidente não altera');
select teste.nega($$ delete from public.envios_email $$, 'presidente não apaga');
select teste.como('admin_painel');
select teste.nega($$ delete from public.envios_email $$, 'admin do painel não apaga');
reset role;

-- Contas inconsistentes são recusadas pelo banco
select teste.nega($$ insert into public.envios_email (modelo, assunto, conteudo_hash, total, processados) values ('x', 'y', repeat('a', 64), 1, 2) $$, 'processados maior que o total', '23514');
select teste.nega($$ insert into public.envios_email (modelo, assunto, conteudo_hash, total, status) values ('x', 'y', repeat('a', 64), 1, 'qualquer') $$, 'status inválido', '23514');

-- Reserva do lote: o UPDATE condicional só vale para uma chamada por vez (é o que a função send-email faz antes do SMTP)
create function teste.reserva(p_id uuid, p_esperado int) returns int language plpgsql as $$
declare n int;
begin
  update public.envios_email set bloqueado_ate = now() + interval '3 minutes'
   where id = p_id and processados = p_esperado and (bloqueado_ate is null or bloqueado_ate < now());
  get diagnostics n = row_count; return n;
end $$;
select teste.ok(teste.reserva((select id from public.envios_email limit 1), 0) = 1, 'primeira chamada reserva o lote');
select teste.ok(teste.reserva((select id from public.envios_email limit 1), 0) = 0, 'segunda chamada ao mesmo tempo não reserva');
update public.envios_email set bloqueado_ate = now() - interval '1 minute';
select teste.ok(teste.reserva((select id from public.envios_email limit 1), 0) = 1, 'reserva vencida pode ser retomada');
select teste.ok(teste.reserva((select id from public.envios_email limit 1), 5) = 0, 'processados diferente do esperado não reserva');
