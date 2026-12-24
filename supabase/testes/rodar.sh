#!/usr/bin/env bash
# Testa o banco do sistema novo num PostgreSQL temporário e local. Não toca no Supabase.
# Uso:  bash supabase/testes/rodar.sh
# No Windows, se o PostgreSQL não estiver no PATH:
#   PGBIN="/c/Program Files/PostgreSQL/18/bin" bash supabase/testes/rodar.sh
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PORTA="${PGPORTA:-54329}"
B="${PGBIN:+$PGBIN/}"
DIR="$(mktemp -d)"
export PGCLIENTENCODING=UTF8
export PGOPTIONS="-c client_min_messages=warning"

parar() {
  "${B}pg_ctl" -D "$DIR/dados" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$DIR"
}
trap parar EXIT

"${B}initdb" -D "$DIR/dados" -U postgres -A trust -E UTF8 --no-locale >/dev/null
"${B}pg_ctl" -D "$DIR/dados" -o "-p $PORTA -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null 2>&1

sql() { "${B}psql" -X -q -h 127.0.0.1 -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
M2=20261210000002_perm02_areas_cargos.sql
M3=20261210000003_tar02_quadro_tarefas.sql
M4=20261217000000_perm05_edicao_por_area.sql
M5=20261222000000_reu01_reunioes_internas.sql
M6=20261222000001_pres01_presenca.sql
M7=20261223000000_reu02_participantes_encaminhamentos.sql
M8=20261224000001_tar04_redistribuicao_prazos.sql
M9=20261224000002_mail02_envio.sql
M10=20261226000000_auto02_certificados.sql
M11=20261225000000_hist03_turmas.sql
M12=20261227000002_hist02_historico.sql
M13=20261227000000_mail03_modelos.sql
M14=20261227000001_tar07_aviso_email.sql
M15=20261228000000_doc01_termos.sql

echo "== Supabase simulado"
sql -f "$RAIZ/testes/00_supabase_simulado.sql"

echo "== Tabelas de conteúdo simuladas (com as regras atuais da produção)"
sql -f "$RAIZ/testes/01_conteudo_simulado.sql"

echo "== Migrations (duas vezes, para provar que podem ser repetidas)"
for _ in 1 2; do
  sql -f "$RAIZ/migrations/$M2" >/dev/null
  sql -f "$RAIZ/migrations/$M3" >/dev/null
  sql -f "$RAIZ/migrations/$M4" >/dev/null
  sql -f "$RAIZ/migrations/$M5" >/dev/null
  sql -f "$RAIZ/migrations/$M6" >/dev/null
  sql -f "$RAIZ/migrations/$M7" >/dev/null
  sql -f "$RAIZ/migrations/$M8" >/dev/null
  sql -f "$RAIZ/migrations/$M9" >/dev/null
  sql -f "$RAIZ/migrations/$M10" >/dev/null
  sql -f "$RAIZ/migrations/$M11" >/dev/null
  sql -f "$RAIZ/migrations/$M12" >/dev/null
  sql -f "$RAIZ/migrations/$M13" >/dev/null
  sql -f "$RAIZ/migrations/$M14" >/dev/null
  sql -f "$RAIZ/migrations/$M15" >/dev/null
done

echo "== Consulta de confirmação (tudo deve ser t)"
CONFIRMA="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-02-confirmar.sql")"
echo "$CONFIRMA"
if echo "$CONFIRMA" | grep -qv '| t$'; then echo "Confirmação falhou"; exit 1; fi

echo "== PERM-05: consulta de confirmação (tudo deve ser t)"
CONFIRMA5="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-05-confirmar.sql")"
echo "$CONFIRMA5"
if echo "$CONFIRMA5" | grep -qv '| t$'; then echo "Confirmação PERM-05 falhou"; exit 1; fi

echo "== REU-01: consulta de confirmação (tudo deve ser t)"
CONFIRMA6="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/reu-01-confirmar.sql")"
echo "$CONFIRMA6"
if echo "$CONFIRMA6" | grep -qv '| t$'; then echo "Confirmação REU-01 falhou"; exit 1; fi

echo "== PRES-01: consulta de confirmação (tudo deve ser t)"
CONFIRMA7="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/pres-01-confirmar.sql")"
echo "$CONFIRMA7"
if echo "$CONFIRMA7" | grep -qv '| t$'; then echo "Confirmação PRES-01 falhou"; exit 1; fi

echo "== MAIL-02: consulta de confirmação (tudo deve ser t)"
CONFIRMA8="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/mail-02-confirmar.sql")"
echo "$CONFIRMA8"
if echo "$CONFIRMA8" | grep -qv '| t$'; then echo "Confirmação MAIL-02 falhou"; exit 1; fi

echo "== AUTO-02: consulta de confirmação (tudo deve ser t)"
CONFIRMA10="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/auto-02-confirmar.sql")"
echo "$CONFIRMA10"
if echo "$CONFIRMA10" | grep -qv '| t$'; then echo "Confirmação AUTO-02 falhou"; exit 1; fi

echo "== HIST-03: consulta de confirmação (tudo deve ser t; a linha 14, contas sem turma, é só aviso antes de ligar o filtro)"
CONFIRMA11="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/hist-03-confirmar.sql")"
echo "$CONFIRMA11"
if echo "$CONFIRMA11" | grep -v '^14 |' | grep -qv '| t$'; then echo "Confirmação HIST-03 falhou"; exit 1; fi

echo "== HIST-02: consulta de confirmação (tudo deve ser t)"
CONFIRMA12="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/hist-02-confirmar.sql")"
echo "$CONFIRMA12"
if echo "$CONFIRMA12" | grep -qv '| t$'; then echo "Confirmação HIST-02 falhou"; exit 1; fi

echo "== TAR-07: consulta de confirmação (tudo deve ser t)"
CONFIRMA14="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/tar-07-confirmar.sql")"
echo "$CONFIRMA14"
if echo "$CONFIRMA14" | grep -qv '| t$'; then echo "Confirmação TAR-07 falhou"; exit 1; fi

echo "== Sobra da versão antiga: a confirmação acusa e reaplicar resolve"
sql -c 'create policy "Admin gerencia cargos" on public.pessoas_cargos for all to authenticated using (true)'
sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-02-confirmar.sql" | grep -q '^5 | .*| f$' \
  || { echo "A confirmação não acusou a regra antiga"; exit 1; }
sql -f "$RAIZ/migrations/$M2" >/dev/null
RESTO="$(sql -t -A -c "select count(*) from pg_policies where policyname = 'Admin gerencia cargos'")"
if [ "$RESTO" != "0" ]; then echo "A regra antiga continuou"; exit 1; fi
echo "ok"

echo "== PERM-05: banco com a versão anterior aplicada (regras 'Área edita ...' que deixavam o colaborador apagar)"
sql <<'SQL'
create policy "Área edita processos seletivos" on public.processos_seletivos for all to authenticated
  using (lida_interno.edita_conteudo('administrativo')) with check (lida_interno.edita_conteudo('administrativo'));
create policy "Área edita eventos" on public.eventos for all to authenticated
  using (lida_interno.edita_conteudo('marketing')) with check (lida_interno.edita_conteudo('marketing'));
create policy "Área edita processo_seletivo_faqs" on public.processo_seletivo_faqs for all to authenticated
  using (lida_interno.edita_conteudo('administrativo')) with check (lida_interno.edita_conteudo('administrativo'));
SQL
sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-05-confirmar.sql" | grep -q '^2 | .*| f$' \
  || { echo "A confirmação PERM-05 não acusou as regras da versão anterior"; exit 1; }
sql -f "$RAIZ/migrations/$M4" >/dev/null
ANTIGAS="$(sql -t -A <<'SQL'
select count(*) from pg_policies where policyname like 'Área edita %'
SQL
)"
if [ "$ANTIGAS" != "0" ]; then echo "A migration deixou regras da versão anterior: $ANTIGAS"; exit 1; fi
sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-05-confirmar.sql" | grep -qv '| t$' && { echo "Confirmação PERM-05 falhou depois da limpeza"; exit 1; }
echo "ok"

echo "== PERM-05: reversão tira só as regras novas e as de admin continuam"
sql -f "$RAIZ/reversao/$M4" >/dev/null
RESTO5="$(sql -t -A <<'SQL'
select (select count(*) from pg_policies where policyname like 'Área %' or policyname like 'Presidência %' or policyname = 'Admin e presidência editam eixos')
  + (select count(*) from pg_proc where proname like 'edita_conteudo%' or proname in ('apaga_conteudo', 'eu_presidente'))
  + (select count(*) from pg_proc where proname = 'guarda_profiles' and prosrc like '%eu_presidente%')
  + (select 1 - count(*) from pg_policies where tablename = 'eventos' and policyname = 'Admins gerenciam')
SQL
)"
if [ "$RESTO5" != "0" ]; then echo "A reversão PERM-05 deixou sobras ou tirou demais: $RESTO5"; exit 1; fi
sql -f "$RAIZ/migrations/$M4" >/dev/null
echo "ok"

echo "== REU-02: confirmação e reversão (tira só as colunas e a função novas)"
sql -t -A -F ' | ' -f "$RAIZ/auditoria/reu-02-confirmar.sql" | tee /dev/stderr | grep -qv '| t$' && { echo "Confirmação REU-02 falhou"; exit 1; }
sql -f "$RAIZ/reversao/$M7" >/dev/null
RESTO8="$(sql -t -A <<'SQL'
select (select count(*) from information_schema.columns where table_name = 'reunioes_internas' and column_name in ('participantes_ids', 'encaminhamentos_lista'))
  + (select count(*) from pg_proc where proname = 'pessoas_para_reunioes')
  + (select 1 - count(*) from information_schema.columns where table_name = 'reunioes_internas' and column_name = 'encaminhamentos')
SQL
)"
if [ "$RESTO8" != "0" ]; then echo "A reversão REU-02 deixou sobras ou tirou demais: $RESTO8"; exit 1; fi
sql -f "$RAIZ/migrations/$M7" >/dev/null
echo "ok"

echo "== REU-01: reversão tira só a tabela e as funções novas, e reaplicar funciona"
sql -f "$RAIZ/reversao/$M7" >/dev/null
sql -f "$RAIZ/reversao/$M5" >/dev/null
RESTO6="$(sql -t -A <<'SQL'
select (select count(*) from pg_class where relname = 'reunioes_internas')
  + (select count(*) from pg_proc where proname like 'reunioes\_%' or proname = 'eh_diretor_de_alguma_area')
  + (select 1 - count(*) from pg_policies where tablename = 'eventos' and policyname = 'Área cria eventos')
SQL
)"
if [ "$RESTO6" != "0" ]; then echo "A reversão REU-01 deixou sobras ou tirou demais: $RESTO6"; exit 1; fi
sql -f "$RAIZ/migrations/$M5" >/dev/null
sql -f "$RAIZ/migrations/$M7" >/dev/null
echo "ok"

echo "== PRES-01: reversão remove só o que criou"
sql -f "$RAIZ/reversao/$M10" >/dev/null  # o AUTO-02 depende da presença
sql -f "$RAIZ/reversao/$M6" >/dev/null
RESTO7="$(sql -t -A <<'SQL'
select (select count(*) from pg_class where relname in ('presencas', 'presenca_termos'))
  + (select count(*) from pg_proc where proname in ('presenca_turmas', 'presenca_alunos', 'presenca_carimbo', 'presenca_valida', 'pode_ver_presenca', 'pode_marcar_presenca', 've_turma_oculta'))
  + (select 1 - count(*) from pg_policies where tablename = 'calendario' and policyname = 'Admins gerenciam')
SQL
)"
if [ "$RESTO7" != "0" ]; then echo "A reversão PRES-01 deixou sobras ou tirou demais: $RESTO7"; exit 1; fi
sql -f "$RAIZ/migrations/$M6" >/dev/null
sql -f "$RAIZ/migrations/$M10" >/dev/null
echo "ok"

echo "== TAR-04: confirmação e reversão (tira só as colunas, o gatilho e as funções novas)"
sql -t -A -F ' | ' -f "$RAIZ/auditoria/tar-04-confirmar.sql" | tee /dev/stderr | grep -qv '| t$' && { echo "Confirmação TAR-04 falhou"; exit 1; }
sql -f "$RAIZ/reversao/$M8" >/dev/null
RESTO9="$(sql -t -A <<'SQL'
select (select count(*) from information_schema.columns where table_name = 'quadro_tarefas' and column_name in ('repassada_por', 'repassada_em'))
  + (select count(*) from pg_proc where proname in ('repassar_tarefa', 'motivo_sem_repasse', 'limpa_repasse'))
  + (select count(*) from pg_trigger where tgname = 'quadro_tarefas_limpa_repasse')
  + (select 1 - count(*) from pg_proc where proname = 'editar_tarefa')
SQL
)"
if [ "$RESTO9" != "0" ]; then echo "A reversão TAR-04 deixou sobras ou tirou demais: $RESTO9"; exit 1; fi
sql -f "$RAIZ/migrations/$M8" >/dev/null
echo "ok"

echo "== AUTO-02: reversão remove só o que criou, e reaplicar funciona"
sql -f "$RAIZ/reversao/$M10" >/dev/null
RESTO10="$(sql -t -A <<'SQL'
select (select count(*) from pg_class where relname in ('certificados', 'certificado_assinaturas', 'certificado_fundos'))
  + (select count(*) from pg_proc where proname in ('emitir_certificados', 'verificar_certificado', 'pode_gerir_certificados'))
  + (select count(*) from pg_policies where policyname like 'Certificados arquivos:%')
  + (select count(*) from storage.buckets where id = 'certificados')
  + (select 1 - count(*) from pg_class where relname = 'presencas')
SQL
)"
if [ "$RESTO10" != "0" ]; then echo "A reversão AUTO-02 deixou sobras ou tirou demais: $RESTO10"; exit 1; fi
sql -f "$RAIZ/migrations/$M10" >/dev/null
echo "ok"

echo "== HIST-03: reversão devolve a leitura aberta e tira só o que criou"
sql -f "$RAIZ/reversao/$M11" >/dev/null
RESTO11="$(sql -t -A <<'SQL'
select (select count(*) from pg_class where relname in ('turmas', 'turma_membros', 'acessos_extras', 'acesso_config'))
  + (select count(*) from information_schema.columns where table_name in ('aulas', 'materiais') and column_name = 'turma_id')
  + (select count(*) from pg_proc where proname in ('ve_conteudo', 've_perfil', 'sugerir_vinculos', 'classificar_conteudo', 'hist_carimbo', 'gerencia_turmas'))
  + (select 3 - count(*) from pg_policies where cmd = 'SELECT' and ((tablename in ('aulas', 'materiais') and regexp_replace(qual, '[() ]', '', 'g') = 'ativo=true') or (tablename = 'profiles' and qual = 'true')))
SQL
)"
if [ "$RESTO11" != "0" ]; then echo "A reversão HIST-03 deixou sobras ou tirou demais: $RESTO11"; exit 1; fi
sql -f "$RAIZ/migrations/$M11" >/dev/null
sql -f "$RAIZ/reversao/$M11" >/dev/null
echo "ok"

echo "== HIST-03: a migration pega variantes de regra aberta e ABORTA se não achar nenhuma"
sql <<'SQL'
drop policy "Membros podem ver aulas ativas" on public.aulas;
drop policy "Membros podem ver materiais ativos" on public.materiais;
drop policy "Perfis visíveis para logados" on public.profiles;
create policy "v1" on public.aulas for select to authenticated using (ativo is true);
create policy "v2" on public.materiais for select to authenticated using (id is not null);
create policy "v3" on public.profiles for select to authenticated using (auth.uid() is not null);
SQL
sql -f "$RAIZ/migrations/$M11" >/dev/null
VARIANTES="$(sql -t -A -c "select count(*) from pg_policies where policyname in ('v1', 'v2', 'v3')")"
if [ "$VARIANTES" != "0" ]; then echo "A migration deixou variante de regra aberta: $VARIANTES"; exit 1; fi
sql -t -A -F ' | ' -f "$RAIZ/auditoria/hist-03-confirmar.sql" | grep -v '^14 |' | grep -qv '| t$' && { echo "Confirmação HIST-03 falhou nas variantes"; exit 1; }
sql -f "$RAIZ/reversao/$M11" >/dev/null
sql -c 'drop policy "Membros podem ver materiais ativos" on public.materiais'
if sql -f "$RAIZ/migrations/$M11" >/dev/null 2>&1; then echo "A migration deveria abortar sem regra aberta em materiais"; exit 1; fi
if [ "$(sql -t -A -c "select count(*) from pg_class where relname = 'turmas'")" != "0" ]; then echo "A migration abortada deixou tabelas"; exit 1; fi
sql -c 'create policy "Membros podem ver materiais ativos" on public.materiais for select to authenticated using (ativo = true)'
echo "ok"

echo "== TAR-07: reversão tira só as três funções e a checagem interna, e reaplicar funciona"
sql -f "$RAIZ/reversao/$M14" >/dev/null
RESTO14="$(sql -t -A <<'SQL'
select (select count(*) from pg_proc where proname in ('pode_avisar_tarefa', 'reservar_aviso_tarefa', 'cancelar_aviso_tarefa', 'aviso_tarefa_conferir'))
  + (select 1 - count(*) from pg_proc where proname = 'repassar_tarefa')
SQL
)"
if [ "$RESTO14" != "0" ]; then echo "A reversão TAR-07 deixou sobras ou tirou demais: $RESTO14"; exit 1; fi
sql -f "$RAIZ/migrations/$M14" >/dev/null
echo "ok"

echo "== Reversão e reaplicação"
sql -f "$RAIZ/reversao/$M15" >/dev/null
sql -f "$RAIZ/reversao/$M14" >/dev/null
sql -f "$RAIZ/reversao/$M13" >/dev/null  # o MAIL-03 depende da regra do MAIL-02
sql -f "$RAIZ/reversao/$M12" >/dev/null
if [ "$(sql -t -A -c "select count(*) from pg_proc where proname in ('historico_turmas', 'historico_pessoas')")" != "0" ]; then echo "A reversão HIST-02 deixou sobras"; exit 1; fi
sql -f "$RAIZ/reversao/$M10" >/dev/null
sql -f "$RAIZ/reversao/$M9" >/dev/null
if [ "$(sql -t -A -c "select count(*) from pg_class where relname = 'envios_email'")" != "0" ]; then echo "A reversão MAIL-02 deixou sobras"; exit 1; fi
sql -f "$RAIZ/reversao/$M8" >/dev/null
sql -f "$RAIZ/reversao/$M6" >/dev/null
sql -f "$RAIZ/reversao/$M7" >/dev/null
sql -f "$RAIZ/reversao/$M5" >/dev/null
sql -f "$RAIZ/reversao/$M4" >/dev/null
sql -f "$RAIZ/reversao/$M3" >/dev/null
sql -f "$RAIZ/reversao/$M2" >/dev/null
SOBRAS="$(sql -t -A -c "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'lida_interno'
     or c.relname in ('areas', 'pessoas_cargos', 'quadro_tarefas', 'quadro_tarefas_historico')")"
FUNCOES="$(sql -t -A -c "select count(*) from pg_proc
  where proname in ('criar_tarefas', 'mover_tarefa', 'editar_tarefa',
    'arquivar_tarefa', 'restaurar_tarefa', 'excluir_tarefa')")"
if [ "$SOBRAS$FUNCOES" != "00" ]; then echo "A reversão deixou sobras: $SOBRAS $FUNCOES"; exit 1; fi
sql -f "$RAIZ/migrations/$M2" >/dev/null
sql -f "$RAIZ/migrations/$M3" >/dev/null
sql -f "$RAIZ/migrations/$M4" >/dev/null
sql -f "$RAIZ/migrations/$M5" >/dev/null
sql -f "$RAIZ/migrations/$M6" >/dev/null
sql -f "$RAIZ/migrations/$M7" >/dev/null
sql -f "$RAIZ/migrations/$M8" >/dev/null
sql -f "$RAIZ/migrations/$M9" >/dev/null
sql -f "$RAIZ/migrations/$M10" >/dev/null
sql -f "$RAIZ/migrations/$M11" >/dev/null
sql -f "$RAIZ/migrations/$M12" >/dev/null
sql -f "$RAIZ/migrations/$M13" >/dev/null
sql -f "$RAIZ/migrations/$M14" >/dev/null
sql -f "$RAIZ/migrations/$M15" >/dev/null
echo "ok"

echo "== Regras por cargo (quadro)"
sql -o /dev/null -f "$RAIZ/testes/10_regras_quadro.sql"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (edição do conteúdo por área)"
sql -o /dev/null -f "$RAIZ/testes/20_edicao_por_area.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (reuniões internas)"
sql -o /dev/null -f "$RAIZ/testes/30_reunioes_internas.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (presença)"
sql -o /dev/null -f "$RAIZ/testes/30_presenca.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (repasse de tarefas)"
sql -o /dev/null -f "$RAIZ/testes/40_repasse_tarefas.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (log de envios de e-mail)"
sql -o /dev/null -f "$RAIZ/testes/40_mail02_envio.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (certificados)"
sql -o /dev/null -f "$RAIZ/testes/50_certificados.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (acesso por turma, HIST-03/04)"
sql -o /dev/null -f "$RAIZ/testes/50_hist03_turmas.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== Regras por cargo (histórico por semestre, HIST-02)"
sql -o /dev/null -f "$RAIZ/testes/60_hist02_historico.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== MAIL-03: consulta de confirmação (tudo deve ser t)"
CONFIRMA12="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/mail-03-confirmar.sql")"
echo "$CONFIRMA12"
if echo "$CONFIRMA12" | grep -qv '| t$'; then echo "Confirmação MAIL-03 falhou"; exit 1; fi

echo "== Regras por cargo (predefinições de e-mail e bucket das fotos, MAIL-03)"
sql -o /dev/null -f "$RAIZ/testes/60_mail03_modelos.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== MAIL-03: reversão remove só o que criou, sem mexer no log do MAIL-02"
sql -f "$RAIZ/reversao/$M13" >/dev/null
RESTO12="$(sql -t -A <<'SQL'
select (select count(*) from pg_class where relname = 'modelos_email_predefinicoes')
  + (select count(*) from pg_proc where proname = 'modelos_email_guarda')
  + (select count(*) from pg_policies where policyname like 'Imagens de e-mail:%')
  + (select count(*) from storage.buckets where id = 'email-imagens')
  + (select 1 - count(*) from pg_class where relname = 'envios_email')
SQL
)"
if [ "$RESTO12" != "0" ]; then echo "A reversão MAIL-03 deixou sobras ou tirou demais: $RESTO12"; exit 1; fi
sql -f "$RAIZ/migrations/$M13" >/dev/null
echo "ok"

echo "== Regras por cargo (aviso de tarefa por e-mail, TAR-07)"
sql -o /dev/null -f "$RAIZ/testes/40_tar07_aviso.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== DOC-01a: consulta de confirmação (tudo deve ser t)"
CONFIRMA15="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/doc-01-confirmar.sql")"
echo "$CONFIRMA15"
if echo "$CONFIRMA15" | grep -qv '| t$'; then echo "Confirmação DOC-01a falhou"; exit 1; fi

echo "== Regras por cargo (termos assinados, DOC-01a)"
sql -o /dev/null -f "$RAIZ/testes/70_doc01_termos.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
sql -c 'drop schema teste cascade' >/dev/null

echo "== DOC-01a: reversão devolve a Presença como era, sem perder o 'entregue'"
sql -f "$RAIZ/reversao/$M15" >/dev/null
RESTO15="$(sql -t -A <<'SQL'
select (select count(*) from pg_proc where proname in ('termos_lista', 'termo_registrar', 'pode_gerir_termos', 'presenca_termos_sincroniza'))
  + (select count(*) from information_schema.columns where table_name = 'presenca_termos' and column_name in ('estado', 'entregue_em', 'dispensa_motivo'))
  + (select count(*) from pg_policies where tablename = 'presenca_termos' and qual like '%pode_gerir_termos%')
SQL
)"
if [ "$RESTO15" != "0" ]; then echo "A reversão DOC-01a deixou sobras: $RESTO15"; exit 1; fi
sql -f "$RAIZ/migrations/$M15" >/dev/null
echo "ok"
