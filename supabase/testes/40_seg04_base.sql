-- SÓ PARA TESTE LOCAL. Nunca rodar no Supabase.
-- Imita as tabelas do fórum, chat e entregas como a produção as deixou depois da SEG-02,
-- incluindo a causa do bug dos contadores (gatilho antigo sem security definer).
alter table public.profiles add column username text, add column avatar_url text;
drop table public.tarefas_ecossistema cascade;

create table public.membros_equipe (user_id uuid, equipe_id uuid);
alter table public.membros_equipe enable row level security;
create policy "le" on public.membros_equipe for select to authenticated using (true);

create table public.tarefas_ecossistema (
  id uuid primary key default gen_random_uuid(), titulo text, equipe_id uuid, atribuido_para uuid);
alter table public.tarefas_ecossistema enable row level security;
create policy "ve da equipe ou atribuida" on public.tarefas_ecossistema for select to authenticated using (
  atribuido_para = auth.uid() or public.is_admin(auth.uid())
  or exists (select 1 from public.membros_equipe me where me.user_id = auth.uid() and me.equipe_id = tarefas_ecossistema.equipe_id));

create table public.entregas (
  id uuid primary key default gen_random_uuid(), tarefa_id uuid references public.tarefas_ecossistema(id) on delete cascade,
  membro_id uuid, descricao text, avaliacao text, avaliado_por uuid, avaliado_em timestamptz,
  created_at timestamptz default now(), updated_at timestamptz default now());
alter table public.entregas enable row level security;
create policy "Membros veem entregas de suas tarefas" on public.entregas for select to authenticated
  using (membro_id = auth.uid() or public.is_admin(auth.uid()));
create policy "Membros podem criar entregas para suas tarefas" on public.entregas for insert to authenticated
  with check (
    membro_id = auth.uid() and coalesce(avaliacao, 'pendente') = 'pendente'
    and avaliado_por is null and avaliado_em is null
    and exists (select 1 from public.tarefas_ecossistema t where t.id = entregas.tarefa_id));

create table public.chat_mensagens (
  id uuid primary key default gen_random_uuid(), equipe_id uuid, autor_id uuid,
  autor_nome text not null, autor_avatar text, mensagem text not null, anexo_url text, anexo_nome text,
  editada boolean default false, created_at timestamptz default now(), updated_at timestamptz default now());
alter table public.chat_mensagens enable row level security;
create policy "le" on public.chat_mensagens for select to authenticated using (
  exists (select 1 from public.membros_equipe me where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id));
create policy "envia" on public.chat_mensagens for insert to authenticated with check (
  autor_id = auth.uid() and exists (select 1 from public.membros_equipe me where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id));
create policy "edita" on public.chat_mensagens for update to authenticated using (autor_id = auth.uid())
  with check (autor_id = auth.uid() and exists (select 1 from public.membros_equipe me where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id));

create table public.forum_posts (
  id uuid primary key default gen_random_uuid(), titulo text, conteudo text, autor_id uuid not null,
  autor_nome text not null, autor_avatar text, total_comentarios int not null default 0,
  total_curtidas int not null default 0, fixado boolean not null default false, ativo boolean not null default true,
  created_at timestamptz default now(), updated_at timestamptz default now());
create table public.forum_comentarios (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.forum_posts(id) on delete cascade,
  conteudo text, autor_id uuid not null, autor_nome text not null, autor_avatar text,
  total_curtidas int not null default 0, ativo boolean not null default true,
  created_at timestamptz default now(), updated_at timestamptz default now());
create table public.forum_curtidas (
  id uuid primary key default gen_random_uuid(), post_id uuid references public.forum_posts(id) on delete cascade,
  comentario_id uuid references public.forum_comentarios(id) on delete cascade, usuario_id uuid not null,
  created_at timestamptz default now());
alter table public.forum_posts enable row level security;
alter table public.forum_comentarios enable row level security;
alter table public.forum_curtidas enable row level security;
create policy "le posts" on public.forum_posts for select to authenticated using (ativo or public.is_admin(auth.uid()));
create policy "cria posts" on public.forum_posts for insert to authenticated
  with check (auth.uid() = autor_id and fixado = false and total_curtidas = 0 and total_comentarios = 0);
create policy "autor edita post" on public.forum_posts for update to authenticated using (autor_id = auth.uid() or public.is_admin(auth.uid()));
create policy "le coment" on public.forum_comentarios for select to authenticated using (ativo or public.is_admin(auth.uid()));
create policy "cria coment" on public.forum_comentarios for insert to authenticated with check (auth.uid() = autor_id and total_curtidas = 0);
create policy "autor edita coment" on public.forum_comentarios for update to authenticated using (autor_id = auth.uid() or public.is_admin(auth.uid()));
create policy "le curtidas" on public.forum_curtidas for select to authenticated using (true);
create policy "curte" on public.forum_curtidas for insert to authenticated with check (usuario_id = auth.uid());
create policy "descurte" on public.forum_curtidas for delete to authenticated using (usuario_id = auth.uid());

-- guarda_forum e o gatilho de contador exatamente como a produção os tinha (SEG-02; contador SEM security definer)
create function public.guarda_forum() returns trigger language plpgsql set search_path = public as $$
declare protegidas text[] := array['id','autor_id','post_id','fixado','total_curtidas','total_comentarios','created_at']; coluna text;
begin
  if current_user in ('anon','authenticated') and pg_trigger_depth() = 1 and not public.is_admin(auth.uid()) then
    foreach coluna in array protegidas loop
      if (to_jsonb(new) -> coluna) is distinct from (to_jsonb(old) -> coluna) then
        raise exception 'Sem permissão para alterar o campo %', coluna using errcode = '42501'; end if;
    end loop;
  end if; return new; end $$;
create trigger guarda_forum_posts before update on public.forum_posts for each row execute function public.guarda_forum();
create trigger guarda_forum_comentarios before update on public.forum_comentarios for each row execute function public.guarda_forum();
create function public.antigo_contador() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if tg_table_name = 'forum_curtidas' then update public.forum_posts set total_curtidas = total_curtidas + 1 where id = new.post_id;
    else update public.forum_posts set total_comentarios = total_comentarios + 1 where id = new.post_id; end if;
  end if; return null; end $$;
create trigger antigo_contador after insert on public.forum_curtidas for each row execute function public.antigo_contador();
create trigger antigo_contador after insert on public.forum_comentarios for each row execute function public.antigo_contador();

create publication supabase_realtime;   -- no Supabase ela existe; só realtime.messages estava nela
