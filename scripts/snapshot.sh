#!/usr/bin/env bash
#
# Saves and restores the local app state: the database and the asset files.
#
#   scripts/snapshot.sh save <name>      Save the current state
#   scripts/snapshot.sh restore <name>   Replace the current state with a saved one
#   scripts/snapshot.sh list             List saved states
#
# Snapshots are stored outside the repo in ~/tile-snapshots (override: SNAPSHOT_DIR).
# Assets are read from data/assets, where a backend started from the repo root stores them.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SNAPSHOT_DIR="${SNAPSHOT_DIR:-$HOME/tile-snapshots}"
CONTAINER_NAME="${POSTGRES_CONTAINER_NAME:-tile-postgres}"
BACKEND_PORT="${SERVER_PORT:-8080}"
ASSETS="data/assets"

fail() { echo "Error: $*" >&2; exit 1; }

usage() {
  echo "Usage: $(basename "$0") save <name> | restore <name> | list" >&2
  exit 1
}

# Runs a command in the Postgres container, where POSTGRES_USER and POSTGRES_DB are set.
in_db() { docker exec -i "$CONTAINER_NAME" sh -c "$1"; }

require_db() {
  in_db 'pg_isready -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' </dev/null \
    || fail "Postgres container '$CONTAINER_NAME' is not ready. Start it with: docker compose up -d postgres"
}

save() {
  local target="$SNAPSHOT_DIR/$1" tmp
  [[ ! -e "$target" ]] || fail "Snapshot '$1' already exists. Choose another name or delete $target"
  [[ -d "$ROOT_DIR/$ASSETS" ]] || fail "Asset folder not found: $ROOT_DIR/$ASSETS"
  require_db

  mkdir -p "$SNAPSHOT_DIR"
  tmp="$(mktemp -d "$SNAPSHOT_DIR/.save.XXXXXX")"
  trap "rm -rf '$tmp'" EXIT
  in_db 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' </dev/null > "$tmp/db.dump"
  tar -czf "$tmp/assets.tgz" -C "$ROOT_DIR" "$ASSETS"
  mv "$tmp" "$target"
  echo "Saved '$1' to $target"
}

restore() {
  local source="$SNAPSHOT_DIR/$1" tmp answer
  [[ -s "$source/db.dump" && -s "$source/assets.tgz" ]] || fail "No complete snapshot '$1' in $SNAPSHOT_DIR"
  if lsof -nP -iTCP:"$BACKEND_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    fail "Something is running on port $BACKEND_PORT. Stop the backend first."
  fi
  require_db

  read -r -p "Replace the current database and $ASSETS with '$1'? [y/N] " answer
  [[ "$answer" == [yY] ]] || fail "Cancelled, nothing was changed."

  # Unpack everything next to the current state first, so a broken snapshot changes nothing.
  mkdir -p "$ROOT_DIR/data"
  tmp="$(mktemp -d "$ROOT_DIR/data/.restore.XXXXXX")"
  trap "rm -rf '$tmp'" EXIT
  tar -xzf "$source/assets.tgz" -C "$tmp"
  [[ -d "$tmp/$ASSETS" ]] || fail "Snapshot '$1' does not contain $ASSETS"
  in_db 'PGOPTIONS="-c client_min_messages=warning" dropdb --if-exists -U "$POSTGRES_USER" snapshot_restore && createdb -U "$POSTGRES_USER" snapshot_restore' </dev/null
  in_db 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d snapshot_restore' < "$source/db.dump"

  in_db 'dropdb --force -U "$POSTGRES_USER" "$POSTGRES_DB" &&
    psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "ALTER DATABASE snapshot_restore RENAME TO \"$POSTGRES_DB\""' </dev/null
  rm -rf "${ROOT_DIR:?}/$ASSETS"
  mv "$tmp/$ASSETS" "$ROOT_DIR/$ASSETS"
  echo "Restored '$1'. Start the backend from the repo root."
}

case "${1:-}" in
  save|restore)
    [[ $# -eq 2 ]] || usage
    [[ "$2" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || fail "Use only letters, digits, '.', '_' and '-' in the name."
    "$1" "$2"
    ;;
  list)
    [[ $# -eq 1 ]] || usage
    [[ ! -d "$SNAPSHOT_DIR" ]] || ls -1 "$SNAPSHOT_DIR"
    ;;
  *) usage ;;
esac
