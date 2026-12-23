-- SÓ PARA TESTE LOCAL. Nunca rodar no Supabase.
-- Imita as tabelas de conteúdo do site com as regras que a produção tem depois de SEG-02/SEG-03:
-- leitura pública só de ativos (ou "exibir_site"), admin (is_admin) gerencia tudo.
create table public.eixos (id serial primary key, titulo text, ativo boolean not null default true);
create table public.eventos (id serial primary key, titulo text, ativo boolean not null default true);
create table public.publicacoes (id serial primary key, titulo text, ativo boolean not null default true);
create table public.calendario (id uuid primary key default gen_random_uuid(), titulo text, ativo boolean not null default true,
  data date, categoria text, tipo text);
create table public.membros (id serial primary key, titulo text, ativo boolean not null default true);
create table public.aulas (id uuid primary key default gen_random_uuid(), data_aula date default current_date, titulo text, ativo boolean not null default true);
create table public.materiais (id uuid primary key default gen_random_uuid(), data_material date default current_date, titulo text, ativo boolean not null default true);
create table public.comunicados (id serial primary key, titulo text);
create table public.contatos (id serial primary key, titulo text);
create table public.processos_seletivos (id uuid primary key default gen_random_uuid(), titulo text, periodo text,
  created_at timestamptz default now(), exibir_site boolean not null default false);

do $$
declare t text;
begin
  -- públicas: leitura só de ativos; admin lê tudo e gerencia
  foreach t in array array['eixos', 'eventos', 'publicacoes', 'calendario', 'membros'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Publico ve ativos" on public.%I for select using (ativo = true)', t);
    execute format('create policy "Admins gerenciam" on public.%I for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
    execute format('create policy "Admins veem tudo" on public.%I for select to authenticated
      using (public.is_admin(auth.uid()))', t);
  end loop;
  -- só para membros logados
  foreach t in array array['aulas', 'materiais'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Membros veem ativos" on public.%I for select to authenticated using (ativo = true)', t);
    execute format('create policy "Admins gerenciam" on public.%I for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
  end loop;
  -- só admin
  foreach t in array array['comunicados', 'contatos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Admins gerenciam" on public.%I for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
  end loop;
  -- processo seletivo: público só o que tem "exibir no site"
  alter table public.processos_seletivos enable row level security;
  create policy "Processos seletivos são públicos" on public.processos_seletivos
    for select using (exibir_site = true);
  create policy "Admins gerenciam" on public.processos_seletivos for all to authenticated
    using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
  foreach t in array array['infos', 'requisitos', 'compromissos', 'cronograma', 'faqs',
                           'resultados_anteriores', 'aprovados'] loop
    execute format('create table public.processo_seletivo_%s (id uuid primary key default gen_random_uuid(),
      processo_id uuid not null references public.processos_seletivos (id) on delete cascade, texto text,
      nome text, ordem integer)', t);
    execute format('alter table public.processo_seletivo_%s enable row level security', t);
    execute format('create policy "Publico" on public.processo_seletivo_%s for select
      using (exists (select 1 from public.processos_seletivos p
        where p.id = processo_seletivo_%s.processo_id and p.exibir_site = true))', t, t);
    execute format('create policy "Admins gerenciam" on public.processo_seletivo_%s for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- Painel: o que hoje só o admin (is_admin) mexe, e as travas por coluna da SEG-02
-- ------------------------------------------------------------
alter table public.profiles add column membro_id uuid, add column cargo text,
  add column username text, add column created_at timestamptz not null default now();
create policy "Perfil proprio" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "Admins atualizam perfis" on public.profiles for update to authenticated
  using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

alter table public.tarefas add column titulo text;
alter table public.equipes add column titulo text;
alter table public.tarefas_ecossistema add column titulo text, add column status text,
  add column concluida_em timestamptz, add column updated_at timestamptz;
create table public.funcoes_equipe (id serial primary key, titulo text);
create table public.membros_equipe (id serial primary key, titulo text, user_id uuid, equipe_id integer, ativo boolean);
create table public.metricas_membros (id serial primary key, titulo text);
create table public.entregas (id serial primary key, titulo text);
create table public.comunicados_ecossistema (id serial primary key, titulo text,
  lido_por uuid[] default '{}', todos_membros boolean default true, destinatarios uuid[], equipe_id integer);

do $$
declare t text;
begin
  foreach t in array array['tarefas', 'equipes', 'tarefas_ecossistema', 'funcoes_equipe', 'membros_equipe',
                           'metricas_membros', 'entregas', 'comunicados_ecossistema'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Admins gerenciam" on public.%I for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
  end loop;
end $$;

-- gatilhos exatamente como a SEG-02 os deixou
create or replace function public.guarda_profiles()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    if (new.id, new.is_admin, new.membro_id, new.cargo, new.username, new.created_at)
       is distinct from
       (old.id, old.is_admin, old.membro_id, old.cargo, old.username, old.created_at) then
      raise exception 'Sem permissão para alterar este campo do perfil' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guarda_profiles before update on public.profiles
  for each row execute function public.guarda_profiles();

create or replace function public.guarda_comunicados_ecossistema()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    if (to_jsonb(new) - 'lido_por') is distinct from (to_jsonb(old) - 'lido_por')
       -- ninguém que já estava na lista pode sair
       or not (coalesce(new.lido_por, '{}') @> coalesce(old.lido_por, '{}'))
       -- só pode acrescentar a si mesmo
       or not (array_remove(coalesce(new.lido_por, '{}'), auth.uid())
               <@ coalesce(old.lido_por, '{}')) then
      raise exception 'Só é possível marcar o comunicado como lido' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guarda_comunicados_ecossistema before update on public.comunicados_ecossistema
  for each row execute function public.guarda_comunicados_ecossistema();

create or replace function public.guarda_tarefas_ecossistema()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    if (to_jsonb(new) - array['status', 'concluida_em', 'updated_at'])
       is distinct from
       (to_jsonb(old) - array['status', 'concluida_em', 'updated_at']) then
      raise exception 'Só é possível alterar o status da tarefa' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guarda_tarefas_ecossistema before update on public.tarefas_ecossistema
  for each row execute function public.guarda_tarefas_ecossistema();

-- como na produção: quem tem acesso à linha pode alterá-la, e os gatilhos limitam as colunas
create policy "Logado altera" on public.tarefas_ecossistema for update to authenticated
  using (true) with check (true);
create policy "Logado altera" on public.comunicados_ecossistema for update to authenticated
  using (true) with check (true);
create policy "Logado le" on public.tarefas_ecossistema for select to authenticated using (true);
create policy "Logado le" on public.comunicados_ecossistema for select to authenticated using (true);
