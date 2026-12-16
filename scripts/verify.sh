#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

usage() {
  echo "Uso: $0 [front|edge|db|all]" >&2
  exit 2
}
if (( $# > 1 )); then usage; fi

verify_front() (
  cd front
  npm run lint
  npm run typecheck
  npm test
  npm run build
)

verify_edge() {
  deno check --no-lock supabase/functions/*/index.ts
  # Los tests preparan sus propias variables. No heredar credenciales ni habilitar red.
  env -i HOME="$HOME" ${DENO_DIR:+DENO_DIR="$DENO_DIR"} \
    "$(command -v deno)" test --no-lock --no-prompt --allow-env \
    --allow-read=supabase/functions supabase/functions
}

case "${1-all}" in
  front) verify_front ;;
  edge) verify_edge ;;
  db) ./scripts/verify-db.sh ;;
  all) verify_front; verify_edge; ./scripts/verify-db.sh ;;
  *) usage ;;
esac
