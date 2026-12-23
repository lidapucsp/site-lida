-- AUTO-02: certificados em PDF gerados no navegador, a partir da presença (PRES-01). Idempotente e aditiva.
-- Cria 3 tabelas, 2 funções públicas, 1 função de cargo e o bucket PRIVADO "certificados" (assinaturas e fundos).
-- O PDF NÃO é guardado: só o registro de cada emissão (pessoa, atividade, data, horas, texto, quem emitiu, código).
-- Não altera nenhuma tabela existente. Depende de PERM-02 (cargos) e PRES-01 (presencas, pode_marcar_presenca).
-- Explicação: supabase/SISTEMA_NOVO_BANCO.md
-- Reversão: supabase/reversao/20261226000000_auto02_certificados.sql
--
-- Quem EMITE e LÊ assinaturas, fundos e registros: quem marca presença (Administrativo, Acadêmico, presidente, admin, is_admin).
-- Quem CADASTRA e REMOVE assinaturas e fundos (tabelas e arquivos): presidente, admin (cargo) e is_admin.
begin;

do $$
begin
  if to_regprocedure('lida_interno.pode_marcar_presenca()') is null
     or to_regprocedure('lida_interno.eh_gestor_geral(uuid)') is null then
    raise exception 'Aplique antes 20261222000001_pres01_presenca.sql';
  end if;
  if to_regclass('public.presencas') is null then
    raise exception 'Tabela presencas não encontrada';
  end if;
end $$;

-- ============================================================
-- 1) Função de cargo
-- ============================================================

create or replace function lida_interno.pode_gerir_certificados()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and (lida_interno.eh_gestor_geral(auth.uid()) or coalesce(public.is_admin(auth.uid()), false))
$$;
revoke all on function lida_interno.pode_gerir_certificados() from public, anon;
grant execute on function lida_interno.pode_gerir_certificados() to authenticated;

-- ============================================================
-- 2) Tabelas
-- ============================================================

-- Imagens de assinatura (o arquivo fica no bucket privado; aqui só o caminho)
create table if not exists public.certificado_assinaturas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 120),
  cargo text not null check (length(btrim(cargo)) between 1 and 120),
  arquivo text not null unique check (arquivo ~ '^assinaturas/[A-Za-z0-9._-]{1,120}$'),
  padrao boolean not null default false,   -- já vem marcada ao emitir
  ordem integer not null default 0,
  criado_por uuid references auth.users (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);

-- Imagens de fundo enviadas (o fundo padrão do LIDA é desenhado pelo site, não fica aqui)
create table if not exists public.certificado_fundos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 120),
  arquivo text not null unique check (arquivo ~ '^fundos/[A-Za-z0-9._-]{1,120}$'),
  criado_por uuid references auth.users (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);

-- Uma linha por certificado emitido. Nome e atividade são cópias (o registro vale mesmo se a turma ou a aula mudar).
create table if not exists public.certificados (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-Z2-9]{8}$'),
  aprovado_id uuid references public.processo_seletivo_aprovados (id) on delete set null,
  calendario_id uuid references public.calendario (id) on delete set null,
  nome text not null,
  atividade text not null,
  data_atividade date not null,
  horas numeric(5, 1) not null check (horas > 0 and horas <= 200),
  texto text not null check (length(btrim(texto)) between 1 and 2000),
  assinaturas text,
  emitido_por uuid references auth.users (id) on delete set null,
  emitido_em timestamptz not null default now()
);
create index if not exists certificados_calendario_idx on public.certificados (calendario_id);
create index if not exists certificados_aprovado_idx on public.certificados (aprovado_id);
create index if not exists certificados_emitido_em_idx on public.certificados (emitido_em desc);

comment on table public.certificados is
  'Registro das emissões de certificado (AUTO-02). Tem o nome de quem recebeu; não guarda o PDF. Só emite a função emitir_certificados.';
comment on table public.certificado_assinaturas is
  'Assinaturas (nome, cargo e caminho da imagem no bucket privado certificados). A imagem NUNCA vai para public/ nem para o git.';
comment on table public.certificado_fundos is
  'Imagens de fundo enviadas para os certificados (caminho no bucket privado certificados).';

-- ============================================================
-- 3) Regras de acesso (RLS)
-- ============================================================

alter table public.certificado_assinaturas enable row level security;
alter table public.certificado_fundos enable row level security;
alter table public.certificados enable row level security;

revoke all on public.certificado_assinaturas, public.certificado_fundos, public.certificados from anon, authenticated;
grant select, delete on public.certificado_assinaturas, public.certificado_fundos to authenticated;
grant insert (nome, cargo, arquivo, padrao, ordem), update (nome, cargo, padrao, ordem) on public.certificado_assinaturas to authenticated;
grant insert (nome, arquivo), update (nome) on public.certificado_fundos to authenticated;
grant select on public.certificados to authenticated;   -- ninguém insere direto: só a função emitir_certificados

drop policy if exists "Assinaturas: ver" on public.certificado_assinaturas;
create policy "Assinaturas: ver" on public.certificado_assinaturas for select to authenticated
  using (lida_interno.pode_marcar_presenca());
drop policy if exists "Assinaturas: cadastrar" on public.certificado_assinaturas;
create policy "Assinaturas: cadastrar" on public.certificado_assinaturas for insert to authenticated
  with check (lida_interno.pode_gerir_certificados());
drop policy if exists "Assinaturas: alterar" on public.certificado_assinaturas;
create policy "Assinaturas: alterar" on public.certificado_assinaturas for update to authenticated
  using (lida_interno.pode_gerir_certificados()) with check (lida_interno.pode_gerir_certificados());
drop policy if exists "Assinaturas: remover" on public.certificado_assinaturas;
create policy "Assinaturas: remover" on public.certificado_assinaturas for delete to authenticated
  using (lida_interno.pode_gerir_certificados());

drop policy if exists "Fundos: ver" on public.certificado_fundos;
create policy "Fundos: ver" on public.certificado_fundos for select to authenticated
  using (lida_interno.pode_marcar_presenca());
drop policy if exists "Fundos: cadastrar" on public.certificado_fundos;
create policy "Fundos: cadastrar" on public.certificado_fundos for insert to authenticated
  with check (lida_interno.pode_gerir_certificados());
drop policy if exists "Fundos: alterar" on public.certificado_fundos;
create policy "Fundos: alterar" on public.certificado_fundos for update to authenticated
  using (lida_interno.pode_gerir_certificados()) with check (lida_interno.pode_gerir_certificados());
drop policy if exists "Fundos: remover" on public.certificado_fundos;
create policy "Fundos: remover" on public.certificado_fundos for delete to authenticated
  using (lida_interno.pode_gerir_certificados());

drop policy if exists "Certificados: ver" on public.certificados;
create policy "Certificados: ver" on public.certificados for select to authenticated
  using (lida_interno.pode_marcar_presenca());

-- ============================================================
-- 4) Emitir (registrar) certificados: o nome, a atividade e a data vêm do banco, não do cliente
-- ============================================================

-- versão anterior (5 parâmetros, sem p_reemitir): sai para não ficar duas funções com o mesmo nome
drop function if exists public.emitir_certificados(uuid, uuid[], numeric, text, uuid[]);

-- Quem já recebeu certificado da atividade só recebe outro com p_reemitir = true (evita emissão em duplicidade sem querer).
create or replace function public.emitir_certificados(
  p_calendario uuid, p_aprovados uuid[], p_horas numeric, p_texto text, p_assinaturas uuid[] default '{}',
  p_reemitir boolean default false
) returns setof public.certificados
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_titulo text; v_data date; v_ativo boolean; v_categoria text; v_tipo text;
  v_ids uuid[]; v_a uuid; v_nome text; v_exibir boolean; v_assin text;
  v_codigo text; v_bytes bytea; v_i integer;
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 letras e números, sem 0 O 1 I
  v_linha public.certificados;
begin
  if not lida_interno.pode_marcar_presenca() then
    raise exception 'Sem permissão para emitir certificados' using errcode = '42501';
  end if;
  if p_horas is null or p_horas <= 0 or p_horas > 200 then
    raise exception 'Horas inválidas' using errcode = '22023';
  end if;
  if p_texto is null or length(btrim(p_texto)) = 0 or length(p_texto) > 2000 then
    raise exception 'Texto inválido' using errcode = '22023';
  end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_aprovados, '{}')) x where x is not null;
  if v_ids is null or cardinality(v_ids) = 0 or cardinality(v_ids) > 300 then
    raise exception 'Escolha de 1 a 300 pessoas' using errcode = '22023';
  end if;

  select c.titulo, c.data::date, c.ativo, c.categoria, c.tipo into v_titulo, v_data, v_ativo, v_categoria, v_tipo
    from public.calendario c where c.id = p_calendario;
  if not found then
    raise exception 'Atividade não encontrada' using errcode = '22023';
  end if;
  if v_ativo is not true then
    raise exception 'Atividade inativa no calendário' using errcode = '22023';
  end if;
  if coalesce(v_categoria, case when v_tipo in ('Reunião', 'Estudo') then 'aula' else 'evento' end) not in ('aula', 'oficina') then
    raise exception 'Só aula ou oficina tem certificado' using errcode = '22023';
  end if;

  select string_agg(s.nome || ' (' || s.cargo || ')', '; ' order by s.ordem, s.nome) into v_assin
    from public.certificado_assinaturas s where s.id = any (coalesce(p_assinaturas, '{}'));

  foreach v_a in array v_ids loop
    select a.nome, p.exibir_site into v_nome, v_exibir
      from public.processo_seletivo_aprovados a
      join public.processos_seletivos p on p.id = a.processo_id
     where a.id = v_a;
    if not found then
      raise exception 'Pessoa não encontrada' using errcode = '22023';
    end if;
    if v_exibir is not true and not lida_interno.ve_turma_oculta() then
      raise exception 'Turma não publicada' using errcode = '22023';
    end if;
    if not exists (select 1 from public.presencas pr where pr.aprovado_id = v_a and pr.calendario_id = p_calendario) then
      raise exception 'Sem presença marcada nessa atividade' using errcode = '22023';
    end if;

    if not coalesce(p_reemitir, false)
       and exists (select 1 from public.certificados c where c.aprovado_id = v_a and c.calendario_id = p_calendario) then
      raise exception 'Já emitido para % nessa atividade (use a reemissão para gerar outro)', v_nome using errcode = '22023';
    end if;

    loop  -- código aleatório de 8 caracteres; repete se já existir
      v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      v_codigo := '';
      for v_i in 0..7 loop
        v_codigo := v_codigo || substr(v_alfabeto, 1 + (get_byte(v_bytes, v_i) % 32), 1);
      end loop;
      exit when not exists (select 1 from public.certificados where codigo = v_codigo);
    end loop;

    insert into public.certificados (codigo, aprovado_id, calendario_id, nome, atividade, data_atividade, horas, texto, assinaturas, emitido_por)
    values (v_codigo, v_a, p_calendario, v_nome, v_titulo, v_data, round(p_horas, 1), btrim(p_texto), v_assin, auth.uid())
    returning * into v_linha;
    return next v_linha;
  end loop;
  return;
end $$;

-- Verificação pública (página opcional /verificar/CODIGO): devolve o mínimo e só com o código exato
create or replace function public.verificar_certificado(p_codigo text)
returns table (nome text, atividade text, data_atividade date, horas numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.nome, c.atividade, c.data_atividade, c.horas
    from public.certificados c
   where c.codigo = upper(btrim(p_codigo))
$$;

revoke all on function public.emitir_certificados(uuid, uuid[], numeric, text, uuid[], boolean), public.verificar_certificado(text) from public, anon;
grant execute on function public.emitir_certificados(uuid, uuid[], numeric, text, uuid[], boolean) to authenticated;
grant execute on function public.verificar_certificado(text) to anon, authenticated;

-- ============================================================
-- 5) Bucket privado "certificados" (assinaturas e fundos). Fora do Supabase real (sem storage), esta parte é pulada.
-- ============================================================

do $$
begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'Sem Supabase Storage: bucket e regras dos arquivos não criados';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('certificados', 'certificados', false, 2097152, array['image/png', 'image/jpeg'])
  on conflict (id) do update
    set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg'];

  execute 'drop policy if exists "Certificados arquivos: ler" on storage.objects';
  execute $p$create policy "Certificados arquivos: ler" on storage.objects for select to authenticated
    using (bucket_id = 'certificados' and lida_interno.pode_marcar_presenca())$p$;
  execute 'drop policy if exists "Certificados arquivos: enviar" on storage.objects';
  execute $p$create policy "Certificados arquivos: enviar" on storage.objects for insert to authenticated
    with check (bucket_id = 'certificados' and lida_interno.pode_gerir_certificados()
                and (name like 'assinaturas/%' or name like 'fundos/%'))$p$;
  execute 'drop policy if exists "Certificados arquivos: alterar" on storage.objects';
  execute $p$create policy "Certificados arquivos: alterar" on storage.objects for update to authenticated
    using (bucket_id = 'certificados' and lida_interno.pode_gerir_certificados())
    with check (bucket_id = 'certificados' and lida_interno.pode_gerir_certificados())$p$;
  execute 'drop policy if exists "Certificados arquivos: apagar" on storage.objects';
  execute $p$create policy "Certificados arquivos: apagar" on storage.objects for delete to authenticated
    using (bucket_id = 'certificados' and lida_interno.pode_gerir_certificados())$p$;
end $$;

commit;

notify pgrst, 'reload schema';
