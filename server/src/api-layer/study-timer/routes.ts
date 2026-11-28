import type { FastifyInstance } from 'fastify';
import {
  getStudyTimer,
  pauseStudyTimer,
  resumeStudyTimer,
  startStudyTimer,
  stopStudyTimer,
  type StudyTimerResult
} from '../../planning-core/index';

interface RouteOptions {
  clock?: () => Date;
}

function now(options: RouteOptions): Date {
  return options.clock ? options.clock() : new Date();
}

function bodyVersion(body: unknown): unknown {
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>).version
    : undefined;
}

function sendResult(reply: any, result: StudyTimerResult): unknown {
  switch (result.kind) {
    case 'ok':
      return result.snapshot;
    case 'stopped':
      return { session: result.session, totalRecordedSeconds: result.totalRecordedSeconds };
    case 'validation_error':
      return reply.code(400).send({ error: result.error });
    case 'not_found':
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Timer session or assignment not found.' } });
    case 'timer_already_running':
      return reply.code(409).send({
        error: { code: 'TIMER_ALREADY_RUNNING', message: 'Stop or pause the running timer before starting or resuming another.' }
      });
    case 'timer_already_paused':
      return reply.code(409).send({
        error: {
          code: 'TIMER_ALREADY_PAUSED',
          message: 'This assignment already has a paused timer. Resume or stop it instead of starting a new one.'
        },
        current: result.snapshot.activeSession
      });
    case 'version_conflict':
      return reply.code(409).send({
        error: { code: 'VERSION_CONFLICT', message: 'This timer changed elsewhere. The latest value is shown.' },
        current: result.current
      });
    case 'state_conflict':
      return reply.code(409).send({
        error: { code: 'TIMER_STATE_CONFLICT', message: 'This timer is no longer in the expected state.' },
        current: result.current
      });
  }
}

export function registerStudyTimerRoutes(app: FastifyInstance, options: RouteOptions = {}): void {
  app.get<{ Params: { assignmentId: string } }>(
    '/api/assignments/:assignmentId/timer',
    async (request, reply) => {
      const snapshot = await getStudyTimer(request.student!.studentId, request.params.assignmentId, now(options));
      if (!snapshot) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
      }
      return snapshot;
    }
  );

  app.post<{ Params: { assignmentId: string } }>(
    '/api/assignments/:assignmentId/timer/start',
    async (request, reply) => sendResult(
      reply,
      await startStudyTimer(request.student!.studentId, request.params.assignmentId, now(options))
    )
  );

  app.post<{ Params: { sessionId: string }; Body: unknown }>(
    '/api/timer/:sessionId/pause',
    async (request, reply) => sendResult(
      reply,
      await pauseStudyTimer(request.student!.studentId, request.params.sessionId, bodyVersion(request.body), now(options))
    )
  );

  app.post<{ Params: { sessionId: string }; Body: unknown }>(
    '/api/timer/:sessionId/resume',
    async (request, reply) => sendResult(
      reply,
      await resumeStudyTimer(request.student!.studentId, request.params.sessionId, bodyVersion(request.body), now(options))
    )
  );

  app.post<{ Params: { sessionId: string }; Body: unknown }>(
    '/api/timer/:sessionId/stop',
    async (request, reply) => sendResult(
      reply,
      await stopStudyTimer(request.student!.studentId, request.params.sessionId, bodyVersion(request.body), now(options))
    )
  );
}
