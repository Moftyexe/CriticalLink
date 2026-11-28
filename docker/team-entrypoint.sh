#!/bin/bash
set -euo pipefail

PGDATA="${PGDATA:-/var/lib/postgresql/data}"
mkdir -p "$PGDATA"

install -m 0644 /run/eu-space/certs/server.crt "$PGDATA/server.crt"
install -m 0600 /run/eu-space/certs/server.key "$PGDATA/server.key"
chown postgres:postgres "$PGDATA/server.crt" "$PGDATA/server.key"

/usr/local/bin/docker-entrypoint.sh \
  postgres \
  -c ssl=on \
  -c ssl_cert_file="$PGDATA/server.crt" \
  -c ssl_key_file="$PGDATA/server.key" &
postgres_pid=$!

for _ in $(seq 1 60); do
  if pg_isready -h 127.0.0.1 -p 5432 -U "${POSTGRES_USER:-sentinel}" -d "${POSTGRES_DB:-EIP}" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

install -m 0600 -o postgres -g postgres /run/eu-space/pg_hba.conf "$PGDATA/pg_hba.conf"
PGPASSWORD="${POSTGRES_PASSWORD}" psql \
  -h 127.0.0.1 \
  -U "${POSTGRES_USER:-sentinel}" \
  -d "${POSTGRES_DB:-EIP}" \
  -c "SELECT pg_reload_conf();" >/dev/null

wait "$postgres_pid"
