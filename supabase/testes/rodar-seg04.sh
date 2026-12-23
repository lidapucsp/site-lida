#!/usr/bin/env bash
# Testa a SEG-04 (fórum, chat, entregas) num PostgreSQL temporário e local. Não toca no Supabase.
# Uso:  PGBIN="/c/Program Files/PostgreSQL/18/bin" bash supabase/testes/rodar-seg04.sh
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PORTA="${PGPORTA:-54331}"
B="${PGBIN:+$PGBIN/}"
DIR="$(mktemp -d)"
export PGCLIENTENCODING=UTF8
export PGOPTIONS="-c client_min_messages=warning"
parar() { "${B}pg_ctl" -D "$DIR/dados" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap parar EXIT
"${B}initdb" -D "$DIR/dados" -U postgres -A trust -E UTF8 --no-locale >/dev/null
"${B}pg_ctl" -D "$DIR/dados" -o "-p $PORTA -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null 2>&1
sql() { "${B}psql" -X -q -h 127.0.0.1 -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

echo "== Supabase simulado e tabelas do fórum/chat/entregas como na produção"
sql -f "$RAIZ/testes/00_supabase_simulado.sql"
sql -f "$RAIZ/testes/40_seg04_base.sql"

echo "== Regras (migration aplicada duas vezes dentro do teste)"
( cd "$RAIZ/testes" && sql -o /dev/null -f 40_seg04.sql )
echo "Verificações que passaram: $(sql -t -A -c 'select last_value from teste.passou')"

echo "== Consulta de confirmação (tudo deve ser t)"
CONF="$(sql -t -A -F ' | ' -f "$RAIZ/auditoria/seg-04-confirmar.sql")"
echo "$CONF"
if echo "$CONF" | grep -qv '| t$'; then echo "Confirmação falhou"; exit 1; fi

echo "== Reversão"
sql -f "$RAIZ/reversao/20261224000000_seg04_defeitos_menores.sql" >/dev/null
RESTO="$(sql -t -A <<'SQL'
select (select count(*) from pg_trigger where tgname in ('zz_seg04_contadores', 'seg04_carimba_autoria', 'seg04_guarda_chat'))
  + (select count(*) from pg_proc where proname like 'seg04\_%')
  + (select count(*) from pg_publication_tables where tablename = 'chat_mensagens')
  + (select count(*) from pg_policies where tablename = 'entregas' and with_check like '%atribuido_para%')
  + (select count(*) from pg_proc where proname = 'guarda_forum' and prosrc like '%old.ativo%')
SQL
)"
if [ "$RESTO" != "0" ]; then echo "A reversão deixou sobras: $RESTO"; exit 1; fi
sql -f "$RAIZ/migrations/20261224000000_seg04_defeitos_menores.sql" >/dev/null
echo "ok (reversão limpa e a migration reaplica)"
