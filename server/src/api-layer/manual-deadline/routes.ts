import type { FastifyInstance } from 'fastify';
import { setStudentDeadline, type StudentDeadlineServiceResult } from '../../planning-core/index';

interface RouteOptions {
  clock?: () => Date;
}

function sendResult(reply: any, result: StudentDeadlineServiceResult): unknown {
  switch (result.kind) {
    case 'ok':
      return result.result;
    case 'validation_error':
      return reply.code(400).send({ error: result.error });
    case 'not_found':
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    case 'version_conflict':
      return reply.code(409).send({
        error: { code: 'VERSION_CONFLICT', message: 'This assignment changed elsewhere. The latest values are shown.' },
        current: result.current
      });
    case 'official_deadline_present':
      return reply.code(409).send({
        error: { code: 'DEADLINE_NOT_EDITABLE', message: 'A Student-entered deadline is only available when no official deadline exists.' },
        current: result.current
      });
  }
}

export function registerManualDeadlineRoutes(app: FastifyInstance, options: RouteOptions = {}): void {
  app.put<{ Params: { assignmentId: string }; Body: unknown }>(
    '/api/assignments/:assignmentId/student-deadline',
    async (request, reply) => sendResult(
      reply,
      await setStudentDeadline({
        studentId: request.student!.studentId,
        assignmentId: request.params.assignmentId,
        body: request.body,
        now: options.clock ? options.clock() : new Date()
      })
    )
  );
}
