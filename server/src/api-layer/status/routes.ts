import type { FastifyInstance, FastifyReply } from 'fastify';
import { setAssignmentStatus, type AssignmentStatusServiceResult } from '../../planning-core/index';

function sendResult(reply: FastifyReply, result: AssignmentStatusServiceResult): unknown {
  switch (result.kind) {
    case 'ok':
      return result.result;
    case 'validation_error':
      return reply.code(400).send({ error: result.error });
    case 'not_found':
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    case 'version_conflict':
      return reply.code(409).send({
        error: { code: 'VERSION_CONFLICT', message: 'This was changed somewhere else. The latest values are shown.' },
        current: result.current
      });
  }
}

export function registerStatusRoutes(app: FastifyInstance): void {
  app.put<{ Params: { assignmentId: string }; Body: unknown }>(
    '/api/assignments/:assignmentId/status',
    async (request, reply) => sendResult(
      reply,
      await setAssignmentStatus({
        studentId: request.student!.studentId,
        assignmentId: request.params.assignmentId,
        body: request.body
      })
    )
  );
}
