#!/usr/bin/env bash
# KoPartner production deploy — server par SSH se chalao
# Usage:
#   cd /path/to/KoPartnerV2_New
#   bash backend_node/scripts/deploy_production.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKEND="$ROOT/backend_node"
FRONTEND="$ROOT/frontend"

echo "==> KoPartner deploy from: $ROOT"

# --- Backend ---
echo "==> Backend: npm install"
cd "$BACKEND"
npm install --omit=dev

if grep -q '^DISABLE_AUTO_RECONCILE=' .env 2>/dev/null; then
  sed -i 's/^DISABLE_AUTO_RECONCILE=.*/DISABLE_AUTO_RECONCILE=true/' .env || true
else
  echo 'DISABLE_AUTO_RECONCILE=true' >> .env
fi

echo "==> Backend: syntax check"
npm run check

echo "==> Backend: restart (pm2)"
if command -v pm2 >/dev/null 2>&1; then
  if pm2 describe kopartner-api >/dev/null 2>&1; then
    pm2 restart kopartner-api --update-env
  elif pm2 list 2>/dev/null | grep -q kopartner; then
    pm2 restart all --update-env
  else
    pm2 start src/server.js --name kopartner-api --cwd "$BACKEND"
    pm2 save
  fi
else
  echo "WARN: pm2 nahi mila. Manual: cd $BACKEND && node src/server.js"
fi

# --- Frontend ---
echo "==> Frontend: npm install + build"
cd "$FRONTEND"
npm install
npm run build

echo "==> Frontend build ready: $FRONTEND/build"
echo "    nginx/public_html ko is build folder se serve karo."

# --- Health ---
sleep 3
PORT="${PORT:-8000}"
if [ -f "$BACKEND/.env" ]; then
  PORT="$(grep -E '^PORT=' "$BACKEND/.env" | cut -d= -f2 | tr -d '"' || echo 8000)"
fi

echo "==> Health check http://127.0.0.1:${PORT}/api/v1/health"
curl -sf "http://127.0.0.1:${PORT}/api/v1/health" | head -c 200 || echo "FAIL — PORT ya process check karo"
echo ""
curl -sf -o /dev/null -w "services/home: HTTP %{http_code} in %{time_total}s\n" \
  --max-time 15 "http://127.0.0.1:${PORT}/api/v1/services/home" || echo "services/home slow — cache warmup ke baad dubara try karo"

echo "==> Done. Browser: https://kopartner.in"
