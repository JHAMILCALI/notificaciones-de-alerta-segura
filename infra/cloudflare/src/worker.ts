import { Container, getContainer } from '@cloudflare/containers';

interface Env {
  APP: DurableObjectNamespace<AlertaSeguraApp>;
  WEB_ORIGIN: string;
  // Secretos (wrangler secret put / secret bulk): nunca en el repositorio.
  DATABASE_URL: string;
  APP_DB_PASSWORD: string;
  CSRF_SECRET: string;
  AUDIT_HMAC_KEY: string;
  SIGNER_PRIVATE_KEY_B64: string;
  TRUST_MANIFEST_B64: string;
  SEED_ADMIN_EMAIL?: string;
  SEED_ADMIN_PASSWORD?: string;
  SEED_ADMIN_NAME?: string;
  SEED_AUDITOR_EMAIL?: string;
  SEED_AUDITOR_PASSWORD?: string;
  SEED_ISSUER1_EMAIL?: string;
  SEED_ISSUER1_PASSWORD?: string;
  SEED_ISSUER2_EMAIL?: string;
  SEED_ISSUER2_PASSWORD?: string;
}

/** El contenedor: nginx escucha en 8080 y reenvía /api a la API (que habla con el firmante por socket Unix). */
export class AlertaSeguraApp extends Container<Env> {
  defaultPort = 8080;
  // Se apaga tras 30 min sin tráfico y arranca solo con la siguiente petición (migra la base al arrancar).
  sleepAfter = '30m';

  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env);
    const optional = Object.fromEntries(
      Object.entries(env).filter(
        ([key, value]) => key.startsWith('SEED_') && typeof value === 'string',
      ),
    ) as Record<string, string>;
    this.envVars = {
      PORT: '8080',
      TRUST_PROXY: '2',
      SEED_ON_START: env.SEED_ADMIN_PASSWORD ? '1' : '0',
      WEB_ORIGIN: env.WEB_ORIGIN,
      DATABASE_URL: env.DATABASE_URL,
      APP_DB_PASSWORD: env.APP_DB_PASSWORD,
      CSRF_SECRET: env.CSRF_SECRET,
      AUDIT_HMAC_KEY: env.AUDIT_HMAC_KEY,
      SIGNER_PRIVATE_KEY_B64: env.SIGNER_PRIVATE_KEY_B64,
      TRUST_MANIFEST_B64: env.TRUST_MANIFEST_B64,
      ...optional,
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Una sola instancia: el estado (sesiones, firmas) vive en PostgreSQL, no en el contenedor.
    return getContainer(env.APP, 'alertasegura').fetch(request);
  },
} satisfies ExportedHandler<Env>;
