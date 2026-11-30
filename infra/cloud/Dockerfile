# Imagen ÚNICA para desplegar en la nube (Cloudflare Containers, Fly, Render, Railway…): nginx sirve la PWA y
# reenvía /api a la API, y el firmante corre en el mismo contenedor con OTRO usuario (10001) y su socket Unix.
# Se construye desde la raíz del repositorio:  docker build -f infra/cloud/Dockerfile -t alertasegura-cloud .
FROM node:24-alpine

RUN apk add --no-cache nginx su-exec openssl && corepack enable
WORKDIR /workspace

# Capa de dependencias: solo depende de los manifiestos.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/signer/package.json apps/signer/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/verification/package.json packages/verification/package.json
COPY tools/trust-cli/package.json tools/trust-cli/package.json
RUN pnpm install --frozen-lockfile

COPY . .
# `prisma generate` exige una URL aunque no se conecte: se usa una ficticia solo en este paso.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm build \
 && mkdir -p /srv/web /opt/signer \
 && cp -r apps/web/dist/. /srv/web/ \
 && cp apps/signer/dist/main.js /opt/signer/main.js

# 10001 = firmante (único que lee la clave privada); 10002 = API y nginx.
RUN addgroup -g 10001 signer && adduser -D -u 10001 -G signer signer \
 && addgroup -g 10002 app && adduser -D -u 10002 -G app app \
 && addgroup app signer \
 && mkdir -p /run/signer /run/secrets /run/trust \
 && chown 10001:10001 /run/signer && chmod 0750 /run/signer \
 && chown 10001:10001 /run/secrets && chmod 0700 /run/secrets \
 && chown 10002:10002 /run/trust

COPY infra/cloud/entrypoint.sh /entrypoint.sh
COPY infra/cloud/nginx.conf /etc/nginx/alertasegura.conf.template
RUN chmod 0755 /entrypoint.sh

ENV NODE_ENV=production PORT=8080

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/api/v1/health || exit 1

ENTRYPOINT ["/entrypoint.sh"]
