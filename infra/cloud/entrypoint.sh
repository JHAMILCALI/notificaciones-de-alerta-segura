#!/bin/sh
# Arranque del contenedor único: prepara secretos, migra la base, crea el rol limitado de la app y levanta
# firmante (usuario 10001), API (10002, sin la clave ni las credenciales del propietario) y nginx.
set -eu

: "${DATABASE_URL:?defina DATABASE_URL (PostgreSQL, rol PROPIETARIO) como secreto}"
: "${APP_DB_PASSWORD:?defina APP_DB_PASSWORD (16+ caracteres) para el rol alertasegura_app}"
: "${CSRF_SECRET:?defina CSRF_SECRET}"
: "${AUDIT_HMAC_KEY:?defina AUDIT_HMAC_KEY}"
: "${WEB_ORIGIN:?defina WEB_ORIGIN (https://dominio-publico)}"
: "${SIGNER_PRIVATE_KEY_B64:?defina SIGNER_PRIVATE_KEY_B64 (PEM PKCS#8 en base64)}"
: "${TRUST_MANIFEST_B64:?defina TRUST_MANIFEST_B64 (manifiesto firmado en base64)}"
PORT="${PORT:-8080}"

# --- secretos a archivos: la clave solo la lee el firmante ---------------------------------------------------
printf '%s' "$SIGNER_PRIVATE_KEY_B64" | base64 -d > /run/secrets/signer-private-key.pem
chown 10001:10001 /run/secrets/signer-private-key.pem && chmod 0400 /run/secrets/signer-private-key.pem
printf '%s' "$TRUST_MANIFEST_B64" | base64 -d > /run/trust/manifest.json
chown 10002:10002 /run/trust/manifest.json && chmod 0444 /run/trust/manifest.json

# --- base de datos: migraciones y rol limitado, con el propietario (solo en este paso) ----------------------------
cd /workspace
export DATABASE_MIGRATION_URL="$DATABASE_URL"
pnpm --filter @alertasegura/database db:deploy
pnpm --filter @alertasegura/database db:roles
if [ "${SEED_ON_START:-0}" = "1" ]; then pnpm --filter @alertasegura/database db:seed; fi
APP_DATABASE_URL="$(node -e "const u=new URL(process.env.DATABASE_MIGRATION_URL);u.username='alertasegura_app';u.password=process.env.APP_DB_PASSWORD;process.stdout.write(u.toString())")"

# --- firmante (10001) ---------------------------------------------------------------------------------------
su-exec 10001:10001 env -i PATH="$PATH" NODE_ENV=production \
  SIGNER_PRIVATE_KEY_PATH=/run/secrets/signer-private-key.pem SIGNER_SOCKET_PATH=/run/signer/signer.sock \
  node /opt/signer/main.js &
SIGNER_PID=$!
for _ in $(seq 1 30); do [ -S /run/signer/signer.sock ] && break; sleep 1; done
[ -S /run/signer/signer.sock ] || { echo "el firmante no abrió su socket" >&2; exit 1; }

# --- API (10002 con el grupo del firmante para el socket): entorno mínimo, sin credenciales del propietario ---
su-exec 10002:10001 env -i PATH="$PATH" NODE_ENV=production PORT=3000 \
  DATABASE_URL="$APP_DATABASE_URL" WEB_ORIGIN="$WEB_ORIGIN" CSRF_SECRET="$CSRF_SECRET" AUDIT_HMAC_KEY="$AUDIT_HMAC_KEY" \
  COOKIE_SECURE=true TRUST_PROXY="${TRUST_PROXY:-2}" \
  SIGNER_SOCKET_PATH=/run/signer/signer.sock TRUST_MANIFEST_FILE=/run/trust/manifest.json \
  RATE_PUBLISH_LIMIT="${RATE_PUBLISH_LIMIT:-10}" \
  node --enable-source-maps /workspace/apps/api/dist/main &
API_PID=$!

# --- nginx (10002): PWA estática y proxy /api -------------------------------------------------------------
sed "s/__PORT__/$PORT/" /etc/nginx/alertasegura.conf.template > /tmp/nginx.conf
su-exec 10002:10002 nginx -c /tmp/nginx.conf -g 'daemon off;' &
NGINX_PID=$!

trap 'kill $SIGNER_PID $API_PID $NGINX_PID 2>/dev/null || true' TERM INT
# Si cualquiera de los tres muere, el contenedor termina y la plataforma lo reinicia.
while kill -0 $SIGNER_PID 2>/dev/null && kill -0 $API_PID 2>/dev/null && kill -0 $NGINX_PID 2>/dev/null; do
  sleep 2
done
echo "un proceso terminó; saliendo" >&2
kill $SIGNER_PID $API_PID $NGINX_PID 2>/dev/null || true
exit 1
