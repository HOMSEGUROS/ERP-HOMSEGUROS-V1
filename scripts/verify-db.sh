#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/front/node_modules/.bin:$PATH"
command -v supabase >/dev/null || { echo 'Instalá las dependencias de front con npm ci.' >&2; exit 1; }
# No usar el proyecto de desarrollo, sus enlaces remotos ni su configuración privada.
tmp=$(mktemp -d /tmp/hom-ci-XXXXXXXXXXXX)
project=$(basename "$tmp" | tr 'A-Z' 'a-z')
db="supabase_db_$project"
cleanup() {
  supabase stop --workdir "$tmp" --project-id "$project" --no-backup
  rm -rf -- "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
mkdir "$tmp/supabase"
cp -R supabase/migrations supabase/seed.sql "$tmp/supabase/"
cat > "$tmp/supabase/config.toml" <<CONFIG
project_id = "$project"
[db]
major_version = 17
port = $((20000 + RANDOM))
CONFIG

supabase db start --workdir "$tmp"
sql() {
  docker exec -i "$db" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}
for test in supabase/tests/*.sql; do
  [[ $test == supabase/tests/asegurado_cotizar_rls.sql ]] && continue
  echo "== $test"
  sql < "$test"
done

# El test de ERP-89 incluye la migración dentro de su propia transacción.
supabase db reset --workdir "$tmp" --version 20261125120000
docker cp "$tmp/supabase" "$db:/tmp/"
historical() {
  echo "== asegurado_cotizar_rls ($1)"
  sql -v "$1=1" -c '\cd /tmp' -f - < supabase/tests/asegurado_cotizar_rls.sql
}
historical normal
historical limpia

# Tras el primer error PostgreSQL rechaza las demás sentencias hasta el rollback.
# Comprobar el motivo original evita aceptar un aborto por otra causa.
expect_rejection() {
  local log="$tmp/$1.log"
  if ! historical "$1" 2>"$log" ||
     [[ $(grep -m1 'ERROR:' "$log") != *"asegurado: $2"* ]]; then
    cat "$log" >&2
    echo "Falló la comprobación del rechazo por $1" >&2
    exit 1
  fi
  echo "OK: rechazo por $1 y rollback verificado"
}
expect_rejection duplicados 'documentos duplicados dentro del mismo productor'
expect_rejection formato 'filas que no cumplen el formato del documento'
