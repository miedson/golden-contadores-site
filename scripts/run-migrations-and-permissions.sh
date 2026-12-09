#!/bin/sh
set -eu

echo "Aplicando migrations pendentes do Prisma."
node ./node_modules/prisma/build/index.js migrate deploy --config ./prisma.config.ts

echo "Aplicando a matriz idempotente de permissões runtime."
database_name=$(node -e 'process.stdout.write(decodeURIComponent(new URL(process.env.MIGRATION_DATABASE_URL).pathname.slice(1)))')
permissions_file=./scripts/sql/03-production-permissions-after-migrations.sql

case "$database_name" in
  golden_website_staging)
    permissions_file=$(mktemp /tmp/runtime-permissions.XXXXXX)
    trap 'rm -f "$permissions_file"' 0 HUP INT TERM
    sed \
      -e 's/website_web/website_web_staging/g' \
      -e 's/website_worker/website_worker_staging/g' \
      ./scripts/sql/03-production-permissions-after-migrations.sql > "$permissions_file"
    ;;
  golden_website|golden_website_local|golden_website_test|golden_website_shadow)
    ;;
  *)
    echo "Nome de banco não permitido para a matriz de permissões de migrations." >&2
    exit 1
    ;;
esac

node ./node_modules/prisma/build/index.js db execute \
  --file "$permissions_file" \
  --config ./prisma.config.ts
