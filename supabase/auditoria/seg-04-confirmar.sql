-- SEG-04: confere a migration 20261224000000_seg04_defeitos_menores.sql. SOMENTE LEITURA.
-- Todas as linhas devem mostrar ok = true.
select * from (
  select 1 as ordem, 'contadores: gatilho de recontagem em curtidas e comentários' as item,
    (select count(*) = 2 from pg_trigger where tgname = 'zz_seg04_contadores' and not tgisinternal) as ok
  union all
  select 2, 'contadores: função recalcula é security definer com search_path fixo',
    exists (select 1 from pg_proc where proname = 'seg04_recalcula_forum' and prosecdef
            and proconfig::text like '%search_path=public%')
  union all
  select 3, 'contadores: nenhum post com contagem diferente da real',
    not exists (select 1 from public.forum_posts p
      where p.total_curtidas is distinct from (select count(*) from public.forum_curtidas c where c.post_id = p.id)
         or p.total_comentarios is distinct from
            (select count(*) from public.forum_comentarios c where c.post_id = p.id and c.ativo is not false))
  union all
  select 4, 'moderação: guarda_forum bloqueia conteúdo desativado e autoria',
    exists (select 1 from pg_proc where proname = 'guarda_forum'
            and prosrc like '%old.ativo is false%' and prosrc like '%autor_nome%')
  union all
  select 5, 'autoria carimbada em fórum (2), chat e entregas',
    (select count(*) = 4 from pg_trigger where tgname = 'seg04_carimba_autoria' and not tgisinternal)
  union all
  select 6, 'chat: edição trava autoria e equipe',
    exists (select 1 from pg_trigger where tgname = 'seg04_guarda_chat' and not tgisinternal)
  union all
  select 7, 'entregas: regra exige tarefa atribuída a quem entrega',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'entregas'
            and policyname = 'Membros podem criar entregas para suas tarefas'
            and with_check like '%atribuido_para%')
  union all
  select 8, 'chat_mensagens está no Realtime',
    exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
            and schemaname = 'public' and tablename = 'chat_mensagens')
) t
order by ordem;
