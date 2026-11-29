import Fastify, { FastifyInstance, FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { sessions } from '../data-access/index';
import { credentialHandling } from '../credential-handling/index';
import { registerAssignmentRoutes } from './assignments/routes';
import { registerAvailabilityRoutes } from './availability/routes';
import { registerCourseRatingRoutes } from './ratings/routes'; // [S-02] Course rating routes
import { registerStartByRoutes } from './start-by/routes';
import { registerRemainingHoursRoutes } from './remaining-hours/routes';
import { registerSubtaskRoutes } from './subtasks/routes';
import { registerAllocationRoutes } from './allocation/routes';

import { registerBalanceWarningRoutes } from './balance-warnings/routes';
import { registerStudyTimerRoutes } from './study-timer/routes'; // [S-15] study timer routes
import { registerManualDeadlineRoutes } from './manual-deadline/routes'; // [S-10] manual deadline routes
import { registerStatusRoutes } from './status/routes'; // [S-08] assignment status routes

// The API Layer reaches the Data Access Layer only through `sessions` (agent.md §4.3, DL-44).
type SessionPrincipal = NonNullable<Awaited<ReturnType<typeof sessions.validate>>>;

declare module 'fastify' {
  interface FastifyRequest {
    student: SessionPrincipal | null;
  }
}

const SESSION_COOKIE = 'sid';

// Everything else requires a valid session (E-02).
const PUBLIC_ROUTES = new Set([
  'GET /api/health',
  'POST /api/demo/session',
  'POST /api/auth/register',
  'POST /api/auth/login'
]);

function setSessionCookie(reply: FastifyReply, sessionId: string, expiresAt: Date): void {
  reply.setCookie(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt
  });
}

export async function buildApp(options: { logger?: boolean; clock?: () => Date; clientDist?: string } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? true, trustProxy: process.env.NODE_ENV === 'production' });

  await app.register(cookie);
  await app.register(fastifyStatic, {
    root: options.clientDist ?? path.resolve(__dirname, '../../../client/dist'),
    prefix: '/',
    wildcard: false
  });

  app.decorateRequest('student', null);

  app.addHook('onRequest', async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? '/';
    if (pathname !== '/api' && !pathname.startsWith('/api/')) {
      return;
    }
    const routeKey = `${request.method} ${pathname}`;
    if (PUBLIC_ROUTES.has(routeKey)) {
      return;
    }
    const sessionId = request.cookies[SESSION_COOKIE];
    const principal = sessionId ? await sessions.validate(sessionId) : null;
    if (!principal) {
      reply.clearCookie(SESSION_COOKIE, { path: '/' });
      reply.code(401).send({ error: { code: 'UNAUTHENTICATED', message: 'A valid session is required.' } });
      return reply;
    }
    request.student = principal;
  });

  app.get('/api/health', async () => {
    return { status: 'ok', sessionsReady: typeof sessions.validate === 'function' };
  });

  // --- Demo Student session (E-02, DL-27) ---
  app.post('/api/demo/session', async (_request, reply) => {
    const { sessionId, expiresAt } = await sessions.issue(sessions.demoStudentId);
    const principal = await sessions.validate(sessionId);
    setSessionCookie(reply, sessionId, expiresAt);
    return { student: principal };
  });

  app.post('/api/auth/register', async (request, reply) => {
    const body = request.body && typeof request.body === 'object'
      ? request.body as Record<string, unknown>
      : {};
    const result = await credentialHandling.register({
      email: body.email,
      displayName: body.displayName,
      password: body.password
    });
    if (result.status === 'invalid') {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Check the highlighted fields and try again.',
          fieldErrors: result.fieldErrors
        }
      });
    }
    if (result.status === 'duplicate-email') {
      return reply.code(409).send({
        error: { code: 'EMAIL_IN_USE', message: 'An account already exists for that email address.' }
      });
    }
    const { sessionId, expiresAt } = await sessions.issue(result.student.studentId);
    const principal = await sessions.validate(sessionId);
    setSessionCookie(reply, sessionId, expiresAt);
    return reply.code(201).send({ student: principal });
  });

  app.post('/api/auth/login', async (request, reply) => {
    const body = request.body && typeof request.body === 'object'
      ? request.body as Record<string, unknown>
      : {};
    const student = await credentialHandling.authenticate(body.email, body.password);
    if (!student) {
      return reply.code(401).send({
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' }
      });
    }
    const { sessionId, expiresAt } = await sessions.issue(student.studentId);
    const principal = await sessions.validate(sessionId);
    setSessionCookie(reply, sessionId, expiresAt);
    return { student: principal };
  });

  app.get('/api/me', async (request) => {
    return { student: request.student };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const sessionId = request.cookies[SESSION_COOKIE];
    if (sessionId) {
      await sessions.expire(sessionId);
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  // [E-05] Assignment list and detail (read-only)
  registerAssignmentRoutes(app);

  // --- Slice route registration (one line per slice, DL-55) ---
  // [S-01] Availability routes
  registerAvailabilityRoutes(app, { clock: options.clock });
  // [S-02] Course rating routes
  registerCourseRatingRoutes(app);
  // [S-03] Start-by date & manual effort routes
  registerStartByRoutes(app);
  // [S-04] Allocation & shortage suggestion routes
  registerAllocationRoutes(app);
  // [S-07] Remaining hours progress report routes
  registerRemainingHoursRoutes(app);
  // [S-08] Assignment status routes
  registerStatusRoutes(app);
  // [S-09] Course-balance & start-by warning routes
  registerBalanceWarningRoutes(app, { clock: options.clock });
  // [S-10] Manual deadline routes
  registerManualDeadlineRoutes(app, { clock: options.clock });
  // [S-14] Subtasks routes
  registerSubtaskRoutes(app);
  // [S-15] Study timer routes
  registerStudyTimerRoutes(app, { clock: options.clock });
  // [S-16] Search, filter & sort routes
  // [S-19] Recurring weekly availability baseline routes

  app.setNotFoundHandler(async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? '/';
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return reply.code(404).send({
        statusCode: 404,
        error: 'Not Found',
        message: `Route ${request.method}:${pathname} not found`
      });
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      return reply.type('text/html; charset=utf-8').sendFile('index.html');
    }
    return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Not Found' });
  });

  return app;
}

export async function startServer(): Promise<void> {
  const app = await buildApp();
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen({ port, host });
}
