-- SEG-02: restante das correções de RLS (aplicar depois da 20261205000000).
-- Idempotente. Não muda tabelas nem colunas e não exige mudança no front.
-- Reversão: supabase/reversao/20261205000001_seg02_endurece_rls.sql
begin;

-- ============================================================
-- 1) Travas por coluna
-- O RLS decide QUAIS LINHAS podem ser alteradas, não quais colunas.
-- Os gatilhos abaixo valem só para chamadas da API (anon/authenticated)
-- feitas por quem não é admin. Service role e SQL Editor não são afetados,
-- nem as alterações feitas por outros gatilhos (pg_trigger_depth > 1).
-- ============================================================

-- profiles: usuário comum não muda admin, vínculo de diretoria, cargo nem username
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

drop trigger if exists guarda_profiles on public.profiles;
create trigger guarda_profiles before update on public.profiles
  for each row execute function public.guarda_profiles();

-- comunicados do ecossistema: usuário comum só pode se marcar como leitor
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

drop trigger if exists guarda_comunicados_ecossistema on public.comunicados_ecossistema;
create trigger guarda_comunicados_ecossistema before update on public.comunicados_ecossistema
  for each row execute function public.guarda_comunicados_ecossistema();

-- tarefas do ecossistema: o responsável só muda o andamento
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

drop trigger if exists guarda_tarefas_ecossistema on public.tarefas_ecossistema;
create trigger guarda_tarefas_ecossistema before update on public.tarefas_ecossistema
  for each row execute function public.guarda_tarefas_ecossistema();

-- fórum: o autor não fixa o próprio post, não infla contadores nem troca a autoria
create or replace function public.guarda_forum()
returns trigger language plpgsql set search_path = public as $$
declare
  protegidas text[] := array['id', 'autor_id', 'post_id', 'fixado',
                             'total_curtidas', 'total_comentarios', 'created_at'];
  coluna text;
begin
  if current_user in ('anon', 'authenticated') and pg_trigger_depth() = 1
     and not public.is_admin(auth.uid()) then
    foreach coluna in array protegidas loop
      if (to_jsonb(new) -> coluna) is distinct from (to_jsonb(old) -> coluna) then
        raise exception 'Sem permissão para alterar o campo %', coluna using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists guarda_forum_posts on public.forum_posts;
create trigger guarda_forum_posts before update on public.forum_posts
  for each row execute function public.guarda_forum();

drop trigger if exists guarda_forum_comentarios on public.forum_comentarios;
create trigger guarda_forum_comentarios before update on public.forum_comentarios
  for each row execute function public.guarda_forum();

-- ============================================================
-- 2) Políticas
-- ============================================================

-- comunicados: só mexe (para marcar como lido) em comunicado que pode ver
alter policy "Membros podem marcar comunicados como lidos" on public.comunicados_ecossistema
  using (
    todos_membros = true
    or auth.uid() = any (destinatarios)
    or exists (select 1 from public.membros_equipe me
               where me.user_id = auth.uid() and me.equipe_id = comunicados_ecossistema.equipe_id)
    or public.is_admin(auth.uid())
  )
  with check (
    todos_membros = true
    or auth.uid() = any (destinatarios)
    or exists (select 1 from public.membros_equipe me
               where me.user_id = auth.uid() and me.equipe_id = comunicados_ecossistema.equipe_id)
    or public.is_admin(auth.uid())
  );

-- chat: ninguém envia em nome de outra pessoa nem move mensagem para outra equipe
alter policy "Membros podem enviar mensagens em sua equipe" on public.chat_mensagens
  with check (
    autor_id = auth.uid()
    and (exists (select 1 from public.membros_equipe me
                 where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id)
         or public.is_admin(auth.uid()))
  );

alter policy "Membros podem editar suas próprias mensagens" on public.chat_mensagens
  with check (
    autor_id = auth.uid()
    and (exists (select 1 from public.membros_equipe me
                 where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id)
         or public.is_admin(auth.uid()))
  );

-- entregas: só em tarefa que a pessoa enxerga, e sem se autoavaliar
alter policy "Membros podem criar entregas para suas tarefas" on public.entregas
  with check (
    membro_id = auth.uid()
    and coalesce(avaliacao, 'pendente') = 'pendente'
    and avaliado_por is null
    and avaliado_em is null
    -- a subconsulta respeita o RLS de tarefas_ecossistema
    and exists (select 1 from public.tarefas_ecossistema t where t.id = entregas.tarefa_id)
  );

-- contatos: o visitante envia a mensagem, mas não define status nem resposta
alter policy "Qualquer pessoa pode enviar mensagem de contato" on public.contatos
  with check (
    coalesce(status, 'novo') = 'novo'
    and coalesce(lido, false) = false
    and resposta is null
    and respondido_por is null
    and respondido_em is null
  );

-- fórum: post e comentário nascem sem destaque e com contadores zerados
alter policy "Membros podem criar posts" on public.forum_posts
  with check (auth.uid() = autor_id and fixado = false
              and total_curtidas = 0 and total_comentarios = 0);

alter policy "Membros podem criar comentários" on public.forum_comentarios
  with check (auth.uid() = autor_id and total_curtidas = 0);

-- ============================================================
-- 3) Permissões de base (segunda barreira, caso um RLS seja desligado)
-- ============================================================
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon;
grant insert on public.contatos to anon;   -- formulário de contato do site

revoke truncate, references, trigger
  on all tables in schema public from authenticated;

-- vale para tabelas criadas daqui em diante
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon;
alter default privileges in schema public
  revoke truncate, references, trigger on tables from authenticated;

-- ============================================================
-- 4) Funções security definer com search_path fixo
-- ============================================================
alter function public.is_admin(uuid) set search_path = public;
alter function public.handle_new_user() set search_path = public;

commit;
