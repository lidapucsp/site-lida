-- Reversão da migration 20261224000000_seg04_defeitos_menores.sql
-- Volta guarda_forum e a regra de entregas ao estado da SEG-02 (20261205000001).
-- Não desfaz o acerto único dos contadores (os valores corretos ficam).
-- ATENÇÃO: o último passo tira chat_mensagens do Realtime. Só rode se o Realtime do chat NÃO
-- existia antes da SEG-04 (a matriz da SEG-02 dizia que só realtime.messages estava publicado).
begin;

drop trigger if exists zz_seg04_contadores on public.forum_curtidas;
drop trigger if exists zz_seg04_contadores on public.forum_comentarios;
drop function if exists public.seg04_recalcula_forum();

drop trigger if exists seg04_carimba_autoria on public.forum_posts;
drop trigger if exists seg04_carimba_autoria on public.forum_comentarios;
drop trigger if exists seg04_carimba_autoria on public.chat_mensagens;
drop trigger if exists seg04_carimba_autoria on public.entregas;
drop function if exists public.seg04_carimba_autoria();
drop trigger if exists seg04_guarda_chat on public.chat_mensagens;
drop function if exists public.seg04_guarda_chat();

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

alter policy "Membros podem criar entregas para suas tarefas" on public.entregas
  with check (
    membro_id = auth.uid()
    and coalesce(avaliacao, 'pendente') = 'pendente'
    and avaliado_por is null
    and avaliado_em is null
    and exists (select 1 from public.tarefas_ecossistema t where t.id = entregas.tarefa_id)
  );

do $$
begin
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_mensagens') then
    alter publication supabase_realtime drop table public.chat_mensagens;
  end if;
end $$;

commit;
