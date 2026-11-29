import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './index';

function sidFrom(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  const match = /sid=([0-9a-f]{64})/.exec(header ?? '');
  if (!match) {
    throw new Error(`no session cookie in: ${header}`);
  }
  return match[1] as string;
}

describe('E-02 demo session (API Layer)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    delete process.env.SESSION_TTL_DAYS;
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('E-02-AC7 refuses a request with no session', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'A valid session is required.' }
    });
  });

  it('E-02-AC8 refuses unknown routes and other methods without a session', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/nothing' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/demo/session' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/logout' })).statusCode).toBe(401);
  });

  it('E-02-AC9 refuses an invalid session cookie', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/me',
      headers: { cookie: `sid=${'a'.repeat(64)}` }
    });
    expect(res.statusCode).toBe(401);
  });

  it('E-02-AC10 health stays public', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
  });

  it('E-02-AC11 demo session sets an HttpOnly SameSite cookie for the demo Student', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/demo/session' });
    expect(res.statusCode).toBe(200);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(res.json().student.displayName).toBe('Demo Student');
  });

  it('E-02-AC12 a valid session reaches /api/me', async () => {
    const login = await app.inject({ method: 'POST', url: '/api/demo/session' });
    const sid = sidFrom(login.headers['set-cookie']);
    const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } });
    expect(me.statusCode).toBe(200);
    expect(me.json().student.displayName).toBe('Demo Student');
  });

  it('E-02-AC13 logout ends the session', async () => {
    const login = await app.inject({ method: 'POST', url: '/api/demo/session' });
    const sid = sidFrom(login.headers['set-cookie']);
    const out = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: `sid=${sid}` } });
    expect(out.statusCode).toBe(200);
    const after = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } });
    expect(after.statusCode).toBe(401);
  });

  it('E-02-AC14 an expired session is refused', async () => {
    process.env.SESSION_TTL_DAYS = '0.00002'; // about 1.7 seconds
    const login = await app.inject({ method: 'POST', url: '/api/demo/session' });
    delete process.env.SESSION_TTL_DAYS;
    const sid = sidFrom(login.headers['set-cookie']);
    const live = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } });
    expect(live.statusCode).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const expired = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } });
    expect(expired.statusCode).toBe(401);
  });

  it('E-02-AC15 the cookie is not Secure by default and is Secure when COOKIE_SECURE=true', async () => {
    const plain = await app.inject({ method: 'POST', url: '/api/demo/session' });
    expect(String(plain.headers['set-cookie'])).not.toMatch(/;\s*Secure/i);
    process.env.COOKIE_SECURE = 'true';
    const secure = await app.inject({ method: 'POST', url: '/api/demo/session' });
    delete process.env.COOKIE_SECURE;
    expect(String(secure.headers['set-cookie'])).toMatch(/;\s*Secure/i);
  });
});

describe('D4 password accounts (Credential Handling + API Layer)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers, normalizes email, issues a session, and rejects duplicate email', async () => {
    const email = `Account-${randomUUID()}@Example.test`;
    const password = 'correct horse battery staple';
    const register = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email, displayName: '  Planner Student  ', password }
    });
    expect(register.statusCode).toBe(201);
    expect(String(register.headers['set-cookie'])).toMatch(/HttpOnly/i);
    expect(String(register.headers['set-cookie'])).toMatch(/SameSite=Lax/i);
    const sid = sidFrom(register.headers['set-cookie']);
    expect(register.json().student).toMatchObject({
      displayName: 'Planner Student',
      email: email.toLowerCase(),
      isSample: false,
      timeZone: 'Asia/Karachi'
    });

    const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } });
    expect(me.statusCode).toBe(200);
    expect(me.json().student.email).toBe(email.toLowerCase());

    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: email.toLowerCase(), displayName: 'Other Student', password }
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe('EMAIL_IN_USE');
  });

  it('validates signup fields and uses a generic error for incorrect credentials', async () => {
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'not-an-email', displayName: ' ', password: 'short' }
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.fieldErrors).toMatchObject({
      email: expect.any(String),
      displayName: expect.any(String),
      password: expect.any(String)
    });

    const email = `login-${randomUUID()}@example.test`;
    const password = 'a sufficiently long password';
    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email, displayName: 'Login Student', password }
    });
    expect(registered.statusCode).toBe(201);

    const incorrect = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: 'wrong password entirely' }
    });
    expect(incorrect.statusCode).toBe(401);
    expect(incorrect.json().error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is incorrect.'
    });

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: email.toUpperCase(), password }
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().student.email).toBe(email);
    const sid = sidFrom(login.headers['set-cookie']);
    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: `sid=${sid}` } });
    expect(logout.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: `sid=${sid}` } })).statusCode).toBe(401);
  });

  it('locks password login after ten consecutive failures', async () => {
    const email = `lock-${randomUUID()}@example.test`;
    const password = 'another sufficiently long password';
    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email, displayName: 'Locked Student', password }
    });
    expect(registered.statusCode).toBe(201);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const failed = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email, password: 'incorrect password value' }
      });
      expect(failed.statusCode).toBe(401);
    }
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password }
    });
    expect(blocked.statusCode).toBe(401);
  });
});
