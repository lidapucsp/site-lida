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

echo "== Supabase simulado"
sql -f "$RAIZ/testes/00_supabase_simulado.sql"

echo "== Migrations (duas vezes, para provar que podem ser repetidas)"
for _ in 1 2; do
  sql -f "$RAIZ/migrations/$M2" >/dev/null
  sql -f "$RAIZ/migrations/$M3" >/dev/null
done

echo "== Consulta de confirmação (tudo deve ser t)"
CONFIRMA="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-02-confirmar.sql")"
echo "$CONFIRMA"
if echo "$CONFIRMA" | grep -qv '| t$'; then echo "Confirmação falhou"; exit 1; fi

echo "== Sobra da versão antiga: a confirmação acusa e reaplicar resolve"
sql -c 'create policy "Admin gerencia cargos" on public.pessoas_cargos for all to authenticated using (true)'
sql -t -A -F ' | ' -f "$RAIZ/auditoria/perm-02-confirmar.sql" | grep -q '^5 | .*| f$' \
  || { echo "A confirmação não acusou a regra antiga"; exit 1; }
sql -f "$RAIZ/migrations/$M2" >/dev/null
RESTO="$(sql -t -A -c "select count(*) from pg_policies where policyname = 'Admin gerencia cargos'")"
if [ "$RESTO" != "0" ]; then echo "A regra antiga continuou"; exit 1; fi
echo "ok"

echo "== Reversão e reaplicação"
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
echo "ok"

echo "== Regras por cargo"
sql -o /dev/null -f "$RAIZ/testes/10_regras_quadro.sql"
echo "(sem falhas)"
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"
