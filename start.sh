#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install --no-audit --no-fund
fi

if [ "${1:-}" = "dev" ]; then
  if [ -n "${2:-}" ]; then
    export PORT="$2"
  fi
  echo "Starting Checkpoint in dev mode..."
  exec npm run dev
fi

if [ ! -d "dist" ]; then
  echo "Building app..."
  npm run build
fi

export NODE_ENV=production
if [ -n "${1:-}" ]; then
  export PORT="$1"
  exec npx tsx server.ts --port "$1"
else
  exec npx tsx server.ts
fi
