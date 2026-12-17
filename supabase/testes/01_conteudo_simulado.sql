-- SÓ PARA TESTE LOCAL. Nunca rodar no Supabase.
-- Imita as tabelas de conteúdo do site com as regras que a produção tem depois de SEG-02/SEG-03:
-- leitura pública só de ativos (ou "exibir_site"), admin (is_admin) gerencia tudo.
create table public.eixos (id serial primary key, titulo text, ativo boolean not null default true);
create table public.eventos (id serial primary key, titulo text, ativo boolean not null default true);
create table public.publicacoes (id serial primary key, titulo text, ativo boolean not null default true);
create table public.calendario (id serial primary key, titulo text, ativo boolean not null default true);
create table public.membros (id serial primary key, titulo text, ativo boolean not null default true);
create table public.aulas (id serial primary key, titulo text, ativo boolean not null default true);
create table public.materiais (id serial primary key, titulo text, ativo boolean not null default true);
create table public.comunicados (id serial primary key, titulo text);
create table public.contatos (id serial primary key, titulo text);
create table public.processos_seletivos (id serial primary key, titulo text, exibir_site boolean not null default false);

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
    execute format('create table public.processo_seletivo_%s (id serial primary key,
      processo_id integer not null references public.processos_seletivos (id), texto text)', t);
    execute format('alter table public.processo_seletivo_%s enable row level security', t);
    execute format('create policy "Publico" on public.processo_seletivo_%s for select
      using (exists (select 1 from public.processos_seletivos p
        where p.id = processo_seletivo_%s.processo_id and p.exibir_site = true))', t, t);
    execute format('create policy "Admins gerenciam" on public.processo_seletivo_%s for all to authenticated
      using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()))', t);
  end loop;
end $$;
