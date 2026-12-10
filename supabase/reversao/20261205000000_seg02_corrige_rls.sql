-- Reversão da migration 20261205000000_seg02_corrige_rls.sql
-- ATENÇÃO: reabre as duas falhas. Use só se algo quebrar, e por pouco tempo.
-- Não é migration: rode à mão no SQL Editor.
begin;

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to public using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Membros podem ver materiais ativos" on public.materiais;
drop policy if exists "Admins podem gerenciar materiais" on public.materiais;
alter table public.materiais disable row level security;

commit;
