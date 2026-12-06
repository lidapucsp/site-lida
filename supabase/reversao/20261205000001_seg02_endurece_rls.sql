-- Reversão da migration 20261205000001_seg02_endurece_rls.sql
-- Volta as regras ao estado do levantamento de 05/12/2026.
-- Não desfaz a correção urgente (20261205000000). Rode à mão no SQL Editor.
begin;

drop trigger if exists guarda_profiles on public.profiles;
drop trigger if exists guarda_comunicados_ecossistema on public.comunicados_ecossistema;
drop trigger if exists guarda_tarefas_ecossistema on public.tarefas_ecossistema;
drop trigger if exists guarda_forum_posts on public.forum_posts;
drop trigger if exists guarda_forum_comentarios on public.forum_comentarios;
drop function if exists public.guarda_profiles();
drop function if exists public.guarda_comunicados_ecossistema();
drop function if exists public.guarda_tarefas_ecossistema();
drop function if exists public.guarda_forum();

alter policy "Membros podem marcar comunicados como lidos" on public.comunicados_ecossistema
  using (true) with check (true);

alter policy "Membros podem enviar mensagens em sua equipe" on public.chat_mensagens
  with check (
    exists (select 1 from public.membros_equipe me
            where me.user_id = auth.uid() and me.equipe_id = chat_mensagens.equipe_id)
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin = true)
  );

alter policy "Membros podem editar suas próprias mensagens" on public.chat_mensagens
  with check (autor_id = auth.uid());

alter policy "Membros podem criar entregas para suas tarefas" on public.entregas
  with check (membro_id = auth.uid());

alter policy "Qualquer pessoa pode enviar mensagem de contato" on public.contatos
  with check (true);

alter policy "Membros podem criar posts" on public.forum_posts
  with check (auth.uid() = autor_id);

alter policy "Membros podem criar comentários" on public.forum_comentarios
  with check (auth.uid() = autor_id);

grant all on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;

alter function public.is_admin(uuid) reset search_path;
alter function public.handle_new_user() reset search_path;

commit;
