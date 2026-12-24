-- Reversão da migration 20261228000000_doc01_termos.sql
-- ATENÇÃO: some o estado "dispensado" e seu motivo (quem estava dispensado volta a "não assinou").
-- "Entregue" não se perde: continua em assinado + link_termo, como na PRES-01.
-- Devolve a Presença como era: qualquer cargo volta a ver o termo; marcar segue com a regra da PRES-01.
begin;

drop function if exists public.termo_registrar(uuid, text, text, text);
drop function if exists public.termos_lista();

drop policy if exists "Termo: ver" on public.presenca_termos;
create policy "Termo: ver" on public.presenca_termos for select to authenticated
  using (lida_interno.pode_ver_presenca());
drop policy if exists "Termo: marcar" on public.presenca_termos;
create policy "Termo: marcar" on public.presenca_termos for insert to authenticated
  with check (lida_interno.pode_marcar_presenca());
drop policy if exists "Termo: alterar" on public.presenca_termos;
create policy "Termo: alterar" on public.presenca_termos for update to authenticated
  using (lida_interno.pode_marcar_presenca()) with check (lida_interno.pode_marcar_presenca());

drop function if exists public.presenca_alunos(uuid);
create function public.presenca_alunos(p_processo uuid)
returns table (aprovado_id uuid, nome text, ordem integer, termo_assinado boolean, link_termo text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not lida_interno.pode_ver_presenca() then
    raise exception 'Sem permissão para ver a presença' using errcode = '42501';
  end if;
  return query
    select a.id, a.nome::text, a.ordem::integer, coalesce(t.assinado, false), t.link_termo
    from public.processo_seletivo_aprovados a
    left join public.presenca_termos t on t.aprovado_id = a.id
    where a.processo_id = p_processo
      and (lida_interno.ve_turma_oculta()
           or exists (select 1 from public.processos_seletivos p where p.id = a.processo_id and p.exibir_site is true))
    order by a.nome;
end $$;

revoke all on function public.presenca_alunos(uuid) from public, anon;
grant execute on function public.presenca_alunos(uuid) to authenticated;
alter table public.presenca_termos drop constraint if exists presenca_termos_link_http;
alter table public.presenca_termos add constraint presenca_termos_link_http
  check (link_termo is null or (length(link_termo) <= 500 and link_termo ~* '^https?://[^[:space:]]+$'));
drop trigger if exists presenca_termos_sincroniza on public.presenca_termos;
drop function if exists public.presenca_termos_sincroniza();
alter table public.presenca_termos drop constraint if exists presenca_termos_motivo_ok;
alter table public.presenca_termos drop constraint if exists presenca_termos_estado_ok;
alter table public.presenca_termos drop column if exists dispensa_motivo;
alter table public.presenca_termos drop column if exists entregue_em;
alter table public.presenca_termos drop column if exists estado;
drop function if exists lida_interno.pode_gerir_termos();

commit;

notify pgrst, 'reload schema';
