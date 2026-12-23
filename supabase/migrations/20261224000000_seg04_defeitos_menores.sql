-- SEG-04: defeitos menores deixados pela auditoria SEG-02.
-- Aditiva e idempotente (pode rodar duas vezes). Não aperta nem afrouxa nada além do descrito,
-- não muda colunas, não exige mudança no front.
-- Aplicar DEPOIS de 20261205000001. Reversão: supabase/reversao/20261224000000_seg04_defeitos_menores.sql
-- Conferir com: supabase/auditoria/seg-04-confirmar.sql
--
-- 1) Contadores do fórum voltam a subir (qualquer pessoa que curte/comenta).
-- 2) Quem não é admin não reativa nem edita post/comentário desativado.
-- 3) Data, nome e avatar de quem cria (fórum, chat, entregas) são carimbados pelo banco.
-- 4) Entrega só em tarefa atribuída a quem entrega.
-- 5) Chat entra no Realtime (atualiza sozinho).
begin;

-- ============================================================
-- 1) Contadores do fórum
-- Causa: a função antiga que mexia em total_curtidas/total_comentarios rodava com o direito de
-- quem curtia/comentava; o RLS de forum_posts só deixa o AUTOR alterar o post, então para os
-- demais o UPDATE atingia 0 linhas, sem erro. Aqui o contador é RECALCULADO (count) por funções
-- security definer. Recalcular é seguro mesmo se o gatilho antigo ainda existir (o valor final
-- é sempre a contagem real, não um "+1" duplicado). Os gatilhos novos têm prefixo zz_ para
-- rodar por último entre os gatilhos AFTER.
-- ============================================================
create or replace function public.seg04_recalcula_forum()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_post uuid;
  v_com uuid;
begin
  if tg_table_name = 'forum_curtidas' then
    if tg_op in ('INSERT', 'UPDATE') then
      v_post := new.post_id; v_com := new.comentario_id;
    end if;
    if tg_op in ('DELETE', 'UPDATE') then
      -- a linha antiga também precisa ser recontada
      update public.forum_posts p set total_curtidas =
        (select count(*) from public.forum_curtidas c where c.post_id = p.id)
        where p.id = old.post_id
          and p.total_curtidas is distinct from
              (select count(*) from public.forum_curtidas c where c.post_id = p.id);
      update public.forum_comentarios m set total_curtidas =
        (select count(*) from public.forum_curtidas c where c.comentario_id = m.id)
        where m.id = old.comentario_id
          and m.total_curtidas is distinct from
              (select count(*) from public.forum_curtidas c where c.comentario_id = m.id);
    end if;
  else -- forum_comentarios
    if tg_op in ('INSERT', 'UPDATE') then v_post := new.post_id; end if;
    if tg_op in ('DELETE', 'UPDATE') then
      update public.forum_posts p set total_comentarios =
        (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false)
        where p.id = old.post_id
          and p.total_comentarios is distinct from
              (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false);
    end if;
  end if;

  if v_post is not null then
    if tg_table_name = 'forum_curtidas' then
      update public.forum_posts p set total_curtidas =
        (select count(*) from public.forum_curtidas c where c.post_id = p.id)
        where p.id = v_post
          and p.total_curtidas is distinct from
              (select count(*) from public.forum_curtidas c where c.post_id = p.id);
    else
      update public.forum_posts p set total_comentarios =
        (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false)
        where p.id = v_post
          and p.total_comentarios is distinct from
              (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false);
    end if;
  end if;
  if v_com is not null then
    update public.forum_comentarios m set total_curtidas =
      (select count(*) from public.forum_curtidas c where c.comentario_id = m.id)
      where m.id = v_com
        and m.total_curtidas is distinct from
            (select count(*) from public.forum_curtidas c where c.comentario_id = m.id);
  end if;
  return null;
end $$;
revoke all on function public.seg04_recalcula_forum() from public, anon, authenticated;

drop trigger if exists zz_seg04_contadores on public.forum_curtidas;
create trigger zz_seg04_contadores after insert or update or delete on public.forum_curtidas
  for each row execute function public.seg04_recalcula_forum();
drop trigger if exists zz_seg04_contadores on public.forum_comentarios;
create trigger zz_seg04_contadores after insert or update of ativo, post_id or delete on public.forum_comentarios
  for each row execute function public.seg04_recalcula_forum();

-- acerto único dos contadores que ficaram para trás (só altera o que está diferente)
update public.forum_posts p set
  total_curtidas = (select count(*) from public.forum_curtidas c where c.post_id = p.id),
  total_comentarios = (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false)
where p.total_curtidas is distinct from (select count(*) from public.forum_curtidas c where c.post_id = p.id)
   or p.total_comentarios is distinct from
      (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false);
update public.forum_comentarios m set
  total_curtidas = (select count(*) from public.forum_curtidas c where c.comentario_id = m.id)
where m.total_curtidas is distinct from (select count(*) from public.forum_curtidas c where c.comentario_id = m.id);

-- ============================================================
-- 2) Fórum: conteúdo desativado (moderação) não volta nem é editado por quem não é admin;
--    e nome/avatar do autor também ficam travados na edição.
--    Substitui guarda_forum (mesmas travas de antes + as novas).
-- ============================================================
create or replace function public.guarda_forum()
returns trigger language plpgsql set search_path = public as $$
declare
  protegidas text[] := array['id', 'autor_id', 'post_id', 'fixado',
                             'total_curtidas', 'total_comentarios', 'created_at',
                             'autor_nome', 'autor_avatar'];
  coluna text;
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    -- desativado: só admin mexe (impede reativar; autor ainda pode desativar o que está ativo)
    if old.ativo is false then
      raise exception 'Conteúdo desativado: só a administração pode alterá-lo' using errcode = '42501';
    end if;
    foreach coluna in array protegidas loop
      if (to_jsonb(new) -> coluna) is distinct from (to_jsonb(old) -> coluna) then
        raise exception 'Sem permissão para alterar o campo %', coluna using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end $$;

-- ============================================================
-- 3) Carimbo de data, nome e avatar na criação (fórum, chat) e data nas entregas.
--    Vale para chamadas da API (anon/authenticated); service role e SQL Editor ficam livres.
--    O que o navegador mandar nesses campos é ignorado.
-- ============================================================
create or replace function public.seg04_carimba_autoria()
returns trigger language plpgsql set search_path = public as $$
declare
  v_nome text;
  v_avatar text;
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1 then
    new.created_at := now();
    new.updated_at := now();
    if tg_table_name in ('forum_posts', 'forum_comentarios', 'chat_mensagens') then
      select coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.username), ''), 'Membro'), p.avatar_url
        into v_nome, v_avatar
        from public.profiles p where p.id = new.autor_id;
      new.autor_nome := coalesce(v_nome, 'Membro');
      new.autor_avatar := v_avatar;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists seg04_carimba_autoria on public.forum_posts;
create trigger seg04_carimba_autoria before insert on public.forum_posts
  for each row execute function public.seg04_carimba_autoria();
drop trigger if exists seg04_carimba_autoria on public.forum_comentarios;
create trigger seg04_carimba_autoria before insert on public.forum_comentarios
  for each row execute function public.seg04_carimba_autoria();
drop trigger if exists seg04_carimba_autoria on public.chat_mensagens;
create trigger seg04_carimba_autoria before insert on public.chat_mensagens
  for each row execute function public.seg04_carimba_autoria();
drop trigger if exists seg04_carimba_autoria on public.entregas;
create trigger seg04_carimba_autoria before insert on public.entregas
  for each row execute function public.seg04_carimba_autoria();

-- chat: na edição, só o texto muda (autoria, equipe e datas de criação ficam travadas)
create or replace function public.seg04_guarda_chat()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1 then
    if (to_jsonb(new) - array['mensagem', 'anexo_url', 'anexo_nome', 'editada', 'updated_at'])
       is distinct from
       (to_jsonb(old) - array['mensagem', 'anexo_url', 'anexo_nome', 'editada', 'updated_at']) then
      raise exception 'Na mensagem só é possível alterar o texto e o anexo' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists seg04_guarda_chat on public.chat_mensagens;
create trigger seg04_guarda_chat before update on public.chat_mensagens
  for each row execute function public.seg04_guarda_chat();

-- ============================================================
-- 4) Entregas: só em tarefa atribuída a quem entrega
--    (mantém todas as condições da SEG-02 e acrescenta atribuido_para = auth.uid()).
--    A subconsulta respeita o RLS de tarefas_ecossistema.
-- ============================================================
alter policy "Membros podem criar entregas para suas tarefas" on public.entregas
  with check (
    membro_id = auth.uid()
    and coalesce(avaliacao, 'pendente') = 'pendente'
    and avaliado_por is null
    and avaliado_em is null
    and exists (select 1 from public.tarefas_ecossistema t
                where t.id = entregas.tarefa_id and t.atribuido_para = auth.uid())
  );

-- ============================================================
-- 5) Chat no Realtime. O front assina "postgres_changes" em chat_mensagens, mas a tabela não
--    estava na publicação, então nada chegava até recarregar. O Realtime respeita o RLS
--    (só quem pode ler a mensagem recebe).
-- ============================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public'
                       and tablename = 'chat_mensagens') then
    alter publication supabase_realtime add table public.chat_mensagens;
  end if;
end $$;

commit;
