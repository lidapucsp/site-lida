-- MAIL-03: predefinições (rascunhos) dos modelos de e-mail e bucket das fotos. Aditiva e idempotente.
-- Depende de 20261224000002_mail02_envio.sql (lida_interno.envios_email_le: admin ou presidente, os mesmos que enviam comunicados).
-- Cria:
--   1) public.modelos_email_predefinicoes: o preenchimento salvo de um modelo (campos do formulário em jsonb),
--      para listar, duplicar e reutilizar. Só admin e presidente leem e escrevem. Não guarda lista de destinatários.
--   2) bucket PÚBLICO "email-imagens" (fotos de professores): precisa ser público porque o e-mail carrega a
--      imagem pelo endereço. Só admin e presidente enviam, trocam e apagam; limite de 2 MB, só PNG e JPG.
-- Reversão: supabase/reversao/20261227000000_mail03_modelos.sql
begin;

do $$
begin
  if to_regprocedure('lida_interno.envios_email_le()') is null then
    raise exception 'Aplique antes 20261224000002_mail02_envio.sql';
  end if;
end $$;

-- ============================================================
-- 1) Predefinições
-- ============================================================
create table if not exists public.modelos_email_predefinicoes (
  id uuid primary key default gen_random_uuid(),
  modelo text not null check (char_length(modelo) between 1 and 60),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  campos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(campos) = 'object' and octet_length(campos::text) <= 30000),
  assunto text check (assunto is null or char_length(assunto) <= 200),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  ultimo_uso_em timestamptz not null default now()
);

comment on table public.modelos_email_predefinicoes is
  'MAIL-03: preenchimentos salvos dos modelos de e-mail (campos do formulário). Só admin e presidente. Sem destinatários.';

create index if not exists modelos_email_predef_modelo_uso
  on public.modelos_email_predefinicoes (modelo, ultimo_uso_em desc);
create index if not exists modelos_email_predef_uso
  on public.modelos_email_predefinicoes (ultimo_uso_em desc);

-- quem criou e quando não mudam; a data de alteração é do servidor
create or replace function lida_interno.modelos_email_guarda()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.criado_por := old.criado_por;
  new.criado_em := old.criado_em;
  new.atualizado_em := now();
  return new;
end $$;
revoke all on function lida_interno.modelos_email_guarda() from public, anon, authenticated;

drop trigger if exists modelos_email_predef_guarda on public.modelos_email_predefinicoes;
create trigger modelos_email_predef_guarda before update on public.modelos_email_predefinicoes
  for each row execute function lida_interno.modelos_email_guarda();

alter table public.modelos_email_predefinicoes enable row level security;

revoke all on public.modelos_email_predefinicoes from public, anon, authenticated;
grant select, insert, update, delete on public.modelos_email_predefinicoes to authenticated;

drop policy if exists "Predefinições de e-mail: ler" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: criar" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: alterar" on public.modelos_email_predefinicoes;
drop policy if exists "Predefinições de e-mail: apagar" on public.modelos_email_predefinicoes;
create policy "Predefinições de e-mail: ler" on public.modelos_email_predefinicoes
  for select to authenticated using (lida_interno.envios_email_le());
create policy "Predefinições de e-mail: criar" on public.modelos_email_predefinicoes
  for insert to authenticated
  with check (lida_interno.envios_email_le() and criado_por is not distinct from auth.uid());
create policy "Predefinições de e-mail: alterar" on public.modelos_email_predefinicoes
  for update to authenticated
  using (lida_interno.envios_email_le()) with check (lida_interno.envios_email_le());
create policy "Predefinições de e-mail: apagar" on public.modelos_email_predefinicoes
  for delete to authenticated using (lida_interno.envios_email_le());

-- ============================================================
-- 2) Bucket público "email-imagens". Fora do Supabase real (sem storage), esta parte é pulada.
-- ============================================================
do $$
begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'Sem Supabase Storage: bucket e regras dos arquivos não criados';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('email-imagens', 'email-imagens', true, 2097152, array['image/png', 'image/jpeg'])
  on conflict (id) do update
    set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg'];

  -- A leitura pelo endereço público não depende de regra. Esta regra só deixa quem envia e-mail listar e trocar arquivos.
  execute 'drop policy if exists "Imagens de e-mail: listar" on storage.objects';
  execute $p$create policy "Imagens de e-mail: listar" on storage.objects for select to authenticated
    using (bucket_id = 'email-imagens' and lida_interno.envios_email_le())$p$;
  execute 'drop policy if exists "Imagens de e-mail: enviar" on storage.objects';
  execute $p$create policy "Imagens de e-mail: enviar" on storage.objects for insert to authenticated
    with check (bucket_id = 'email-imagens' and lida_interno.envios_email_le() and name like 'fotos/%')$p$;
  execute 'drop policy if exists "Imagens de e-mail: alterar" on storage.objects';
  execute $p$create policy "Imagens de e-mail: alterar" on storage.objects for update to authenticated
    using (bucket_id = 'email-imagens' and lida_interno.envios_email_le())
    with check (bucket_id = 'email-imagens' and lida_interno.envios_email_le() and name like 'fotos/%')$p$;
  execute 'drop policy if exists "Imagens de e-mail: apagar" on storage.objects';
  execute $p$create policy "Imagens de e-mail: apagar" on storage.objects for delete to authenticated
    using (bucket_id = 'email-imagens' and lida_interno.envios_email_le())$p$;
end $$;

commit;
