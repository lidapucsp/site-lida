-- Reversão da migration 20261210000002_perm02_areas_cargos.sql
-- Reverta ANTES a 20261217000000 (edição por área) e a 20261210000003 (quadro de tarefas), se aplicadas.
-- ATENÇÃO: apaga os cargos cadastrados. O site atual não usa nada disso.
-- Rode à mão no SQL Editor.
begin;

do $$
begin
  if to_regclass('public.quadro_tarefas') is not null then
    raise exception 'Reverta antes a 20261210000003_tar02_quadro_tarefas.sql';
  end if;
  if to_regprocedure('lida_interno.edita_conteudo(text)') is not null then
    raise exception 'Reverta antes a 20261217000000_perm05_edicao_por_area.sql';
  end if;
end $$;

drop table if exists public.pessoas_cargos;
drop table if exists public.areas;
drop schema if exists lida_interno cascade;

commit;

notify pgrst, 'reload schema';
