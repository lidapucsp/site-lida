-- REU-02: participantes por pessoa cadastrada e encaminhamentos estruturados. Aditiva e idempotente.
-- Depende de 20261222000000_reu01_reunioes_internas.sql. NÃO altera a REU-01: só acrescenta colunas e uma função.
--   participantes_ids        uuid[]  pessoas cadastradas que participaram (o texto livre `participantes` segue para externos)
--   encaminhamentos_lista    jsonb   lista de {quem_id, quem_nome, o_que, ate_quando}, validada por CHECK
--   encaminhamentos (texto)  vira "texto antigo": continua guardado e é mostrado se tiver conteúdo
--   public.pessoas_para_reunioes()   id e nome de quem tem cadastro, só para quem já tem cargo (ou admin do painel)
-- Permissões das reuniões não mudam (as regras da REU-01 valem para as colunas novas).
-- Reversão: supabase/reversao/20261223000000_reu02_participantes_encaminhamentos.sql
begin;

do $$
begin
  if to_regclass('public.reunioes_internas') is null
     or to_regprocedure('lida_interno.reunioes_ve()') is null then
    raise exception 'Aplique antes 20261222000000_reu01_reunioes_internas.sql';
  end if;
end $$;

alter table public.reunioes_internas
  add column if not exists participantes_ids uuid[] not null default '{}',
  add column if not exists encaminhamentos_lista jsonb not null default '[]'::jsonb;

alter table public.reunioes_internas drop constraint if exists reunioes_participantes_ids_ok;
alter table public.reunioes_internas add constraint reunioes_participantes_ids_ok
  check (cardinality(participantes_ids) <= 100 and array_position(participantes_ids, null) is null);

alter table public.reunioes_internas drop constraint if exists reunioes_encaminhamentos_lista_ok;
alter table public.reunioes_internas add constraint reunioes_encaminhamentos_lista_ok
  check (
    jsonb_typeof(encaminhamentos_lista) = 'array'
    and jsonb_array_length(encaminhamentos_lista) <= 50
    and pg_column_size(encaminhamentos_lista) <= 60000
    -- cada linha: objeto com quem_id (uuid ou nulo), quem_nome (texto), o_que (texto não vazio; o tamanho total é limitado abaixo), ate_quando (AAAA-MM-DD ou nulo);
    -- e alguém responsável: o id ou o nome
    and not jsonb_path_exists(encaminhamentos_lista, '$[*] ? (!(
        @.type() == "object"
        && @.o_que.type() == "string" && @.o_que like_regex "^.+$" flag "s"
        && (@.quem_id.type() == "null" || (@.quem_id.type() == "string" && @.quem_id like_regex "^[0-9a-fA-F-]{36}$"))
        && @.quem_nome.type() == "string" && @.quem_nome like_regex "^.{0,200}$" flag "s"
        && (@.quem_id.type() == "string" || @.quem_nome like_regex "^.{1,200}$" flag "s")
        && (@.ate_quando.type() == "null" || (@.ate_quando.type() == "string" && @.ate_quando like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"))
      ))')
  );

-- Quem pode escolher participantes: só id e nome (nunca e-mail nem outros dados do perfil).
create or replace function public.pessoas_para_reunioes()
returns table (id uuid, nome text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.username), ''), 'Sem nome')
  from public.profiles p
  where lida_interno.reunioes_ve()
  order by 2
$$;

revoke all on function public.pessoas_para_reunioes() from public, anon;
grant execute on function public.pessoas_para_reunioes() to authenticated;

commit;
