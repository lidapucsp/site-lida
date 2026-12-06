-- SEG-02: os dois itens urgentes (aplicados à mão em 05/12 via seg-urgente.sql).
-- Idempotente: pode rodar mesmo que o seg-urgente.sql já tenha sido aplicado.
-- Reversão: supabase/reversao/20261205000000_seg02_corrige_rls.sql
begin;

-- Pré-condições: se alguma falhar, nada é alterado.
do $$
begin
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'Função public.is_admin(uuid) não encontrada';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and cmd in ('UPDATE', 'ALL')
      and policyname <> 'Users can update own profile'
  ) then
    raise exception 'profiles ficaria sem outra regra de UPDATE';
  end if;
end $$;

-- 1) Remove a regra que deixava o usuário comum alterar o próprio is_admin.
drop policy if exists "Users can update own profile" on public.profiles;

-- 2) materiais: liga o RLS. Membros leem os ativos; admins gerenciam tudo.
alter table public.materiais enable row level security;

drop policy if exists "Membros podem ver materiais ativos" on public.materiais;
create policy "Membros podem ver materiais ativos" on public.materiais
  for select to authenticated using (ativo = true);

drop policy if exists "Admins podem gerenciar materiais" on public.materiais;
create policy "Admins podem gerenciar materiais" on public.materiais
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

commit;
