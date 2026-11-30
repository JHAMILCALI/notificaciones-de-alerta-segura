import { Role } from '@alertasegura/database';
import {
  ApiErrorSchema,
  CSRF_HEADER,
  RegisterResponseSchema,
  UserListResponseSchema,
} from '@alertasegura/shared';
import {
  API,
  auditRows,
  createTestApp,
  createUser,
  fetchCsrf,
  loggedInBrowser,
  type TestApp,
} from './support/app';

describe('Crear cuenta desde el login: solicitud de EMISOR que queda PENDING hasta que un ADMIN la aprueba', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  const nuevo = () => ({
    email: `solicitante-${Math.random().toString(36).slice(2, 10)}@test.local`,
    displayName: 'Persona Solicitante',
    password: `Pw-${Math.random().toString(36).slice(2)}-clave-larga`,
  });

  async function registrar(body: unknown, status: number) {
    const agent = t.browser();
    const csrf = await fetchCsrf(agent);
    return agent
      .post(`${API}/auth/register`)
      .set(CSRF_HEADER, csrf)
      .send(body as object)
      .expect(status);
  }

  it('crea la cuenta como ISSUER PENDING (el rol y el estado los fija el servidor), la audita y no abre sesión', async () => {
    const data = nuevo();
    const res = await registrar(data, 202);
    expect(RegisterResponseSchema.parse(res.body)).toEqual({ received: true });
    expect(res.headers['set-cookie']).toBeUndefined();

    const user = await t.prisma.user.findUniqueOrThrow({
      where: { email: data.email },
    });
    expect(user).toMatchObject({
      role: Role.ISSUER,
      status: 'PENDING',
      displayName: data.displayName,
      createdById: null,
    });
    // la contraseña nunca se guarda en claro
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toContain(data.password);

    const rows = await auditRows(t.prisma, {
      action: 'USER_REGISTERED',
      targetId: user.id,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ outcome: 'SUCCESS', actorId: null });
    expect(JSON.stringify(rows[0]?.metadata)).not.toContain(data.password);
  });

  it('ignora cualquier intento de elegir el rol: un campo extra se rechaza y no se crea nada', async () => {
    const data = { ...nuevo(), role: 'ADMIN' };
    const res = await registrar(data, 400);
    expect(ApiErrorSchema.parse(res.body).code).toBe('VALIDATION_FAILED');
    expect(
      await t.prisma.user.findUnique({ where: { email: data.email } }),
    ).toBeNull();
  });

  it.each([
    ['contraseña corta', { password: 'corta' }],
    ['correo inválido', { email: 'no-es-correo' }],
    ['nombre vacío', { displayName: ' ' }],
  ])('rechaza %s con VALIDATION_FAILED', async (_nombre, over) => {
    const res = await registrar({ ...nuevo(), ...over }, 400);
    expect(ApiErrorSchema.parse(res.body).code).toBe('VALIDATION_FAILED');
  });

  it('exige el token CSRF', async () => {
    const res = await t
      .browser()
      .post(`${API}/auth/register`)
      .send(nuevo())
      .expect(403);
    expect(ApiErrorSchema.parse(res.body).code).toBe('CSRF_INVALID');
  });

  it('con un correo que ya existe responde exactamente igual y no toca la cuenta existente', async () => {
    const existing = await createUser(t.prisma, Role.ISSUER);
    const before = await t.prisma.user.findUniqueOrThrow({
      where: { id: existing.id },
    });
    const res = await registrar({
      email: existing.email,
      displayName: 'Intruso',
      password: 'otra-clave-muy-larga-123',
    }, 202);
    expect(res.body).toEqual({ received: true });

    const after = await t.prisma.user.findUniqueOrThrow({
      where: { id: existing.id },
    });
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.displayName).toBe(before.displayName);
    expect(after.status).toBe('ACTIVE');

    const rows = await auditRows(t.prisma, {
      action: 'USER_REGISTERED',
      outcome: 'DENIED',
    });
    expect(
      rows.some(
        (r) => (r.metadata as { email?: string }).email === existing.email,
      ),
    ).toBe(true);
  });

  it('PENDING: con la contraseña correcta recibe ACCOUNT_PENDING (403); con una incorrecta, el 401 genérico; nunca hay sesión', async () => {
    const data = nuevo();
    await registrar(data, 202);

    const agent = t.browser();
    const csrf = await fetchCsrf(agent);
    const pendiente = await agent
      .post(`${API}/auth/login`)
      .set(CSRF_HEADER, csrf)
      .send({ email: data.email, password: data.password })
      .expect(403);
    expect(ApiErrorSchema.parse(pendiente.body).code).toBe('ACCOUNT_PENDING');
    expect(pendiente.headers['set-cookie']).toBeUndefined();

    const mala = await agent
      .post(`${API}/auth/login`)
      .set(CSRF_HEADER, csrf)
      .send({ email: data.email, password: 'no-es-la-contrasena-123' })
      .expect(401);
    expect(ApiErrorSchema.parse(mala.body).code).toBe('INVALID_CREDENTIALS');
  });

  it('el ADMIN la ve como PENDING en /admin/users, la aprueba y entonces entra como ISSUER; todo queda auditado', async () => {
    const data = nuevo();
    await registrar(data, 202);
    const admin = await createUser(t.prisma, Role.ADMIN);
    const a = await loggedInBrowser(t, admin);

    const list = await a.agent.get(`${API}/admin/users`).expect(200);
    const row = UserListResponseSchema.parse(list.body).users.find(
      (u) => u.email === data.email,
    );
    expect(row).toMatchObject({ status: 'PENDING', role: 'ISSUER' });

    await a.agent
      .patch(`${API}/admin/users/${row?.id}/status`)
      .set(CSRF_HEADER, a.csrfToken)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const entrada = await loggedInBrowser(t, {
      id: row?.id ?? '',
      email: data.email,
      password: data.password,
      role: Role.ISSUER,
      displayName: data.displayName,
    });
    const me = await entrada.agent.get(`${API}/auth/me`).expect(200);
    expect((me.body as { user: { role: string } }).user.role).toBe('ISSUER');

    const cambios = await auditRows(t.prisma, {
      action: 'USER_STATUS_CHANGED',
      targetId: row?.id,
    });
    expect(cambios[0]?.metadata).toMatchObject({
      anterior: 'PENDING',
      nuevo: 'ACTIVE',
    });
  });

  it('el ADMIN no puede devolver una cuenta a PENDING con la API de estado', async () => {
    const admin = await createUser(t.prisma, Role.ADMIN);
    const victim = await createUser(t.prisma, Role.ISSUER);
    const a = await loggedInBrowser(t, admin);
    await a.agent
      .patch(`${API}/admin/users/${victim.id}/status`)
      .set(CSRF_HEADER, a.csrfToken)
      .send({ status: 'PENDING' })
      .expect(400);
  });
});
