#!/bin/sh
set -e

# Aplica migrations pendentes antes de subir a API
node dist/db/migrate.js latest

# O seed APAGA e recria os dados de demonstração: só roda se pedido explicitamente
if [ "$SEED_ON_START" = "true" ]; then
  node dist/db/migrate.js seed
fi

exec node dist/src/server.js
