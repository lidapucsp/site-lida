-- MAIL-02: registro dos envios de e-mail em lotes (função send-email). Aditiva e idempotente.
-- Depende de 20261210000002_perm02_areas_cargos.sql (lida_interno.tem_cargo, public.is_admin).
-- Cria public.envios_email: um registro por envio, com o progresso (para continuar o próximo lote) e as falhas.
--   NÃO guarda o texto do e-mail nem os campos do formulário: só modelo, assunto, um resumo (hash) do
--   conteúdo, os destinatários (e-mail e primeiro nome) e o resultado. Quem grava é a função (service_role).
--   Quem lê pelo painel: admin ou presidente. Ninguém altera nem apaga pelo navegador.
-- Reversão: supabase/reversao/20261224000002_mail02_envio.sql
begin;

do $$
begin
  if to_regprocedure('public.is_admin(uuid)') is null
     or to_regprocedure('lida_interno.tem_cargo(uuid,text)') is null then
    raise exception 'Aplique antes 20261210000002_perm02_areas_cargos.sql';
  end if;
end $$;

create table if not exists public.envios_email (
  id uuid primary key default gen_random_uuid(),
  enviado_por uuid references public.profiles (id) on delete set null,
  modelo text not null,
  assunto text not null check (char_length(assunto) between 1 and 200),
  conteudo_hash text not null check (char_length(conteudo_hash) = 64),
  destinatarios jsonb not null default '[]'::jsonb check (jsonb_typeof(destinatarios) = 'array'),
  total integer not null check (total >= 0),
  processados integer not null default 0 check (processados >= 0),
  enviados integer not null default 0 check (enviados >= 0),
  falhas jsonb not null default '[]'::jsonb check (jsonb_typeof(falhas) = 'array'),
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'concluido', 'parcial', 'falha', 'interrompido')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  bloqueado_ate timestamptz,
  constraint envios_email_contas_ok check (processados <= total and enviados <= processados)
);

comment on table public.envios_email is
  'MAIL-02: log dos envios de e-mail em lotes. Sem o texto do e-mail. Gravado só pela função send-email';

-- reserva do lote em curso (a função grava antes de mandar os e-mails; ver docs/emails/MAIL-02.md)
alter table public.envios_email add column if not exists bloqueado_ate timestamptz;

create index if not exists envios_email_conteudo on public.envios_email (conteudo_hash) where status in ('em_andamento', 'interrompido');
create index if not exists envios_email_criado_em on public.envios_email (criado_em desc);

alter table public.envios_email enable row level security;

-- admin do painel ou presidente (a consulta de cargos roda com o poder do dono, como nas demais regras)
create or replace function lida_interno.envios_email_le()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (coalesce(public.is_admin(auth.uid()), false) or lida_interno.tem_cargo(auth.uid(), 'presidente'))
$$;
revoke all on function lida_interno.envios_email_le() from public, anon, authenticated;
grant execute on function lida_interno.envios_email_le() to authenticated;

-- ninguém além do service_role escreve; visitante não lê nada
revoke all on public.envios_email from public, anon, authenticated;
grant select on public.envios_email to authenticated;

drop policy if exists "Envios de e-mail: admin e presidente leem" on public.envios_email;
create policy "Envios de e-mail: admin e presidente leem" on public.envios_email
  for select to authenticated
  using (lida_interno.envios_email_le());

commit;
