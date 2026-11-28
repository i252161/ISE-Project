import type { FastifyInstance } from 'fastify';
import { createSubtask, deleteSubtask, listSubtasks, patchSubtask } from '../../planning-core/index';

function sendValidation(reply: any, result: any): void {
  reply.code(400).send({
    error: {
      code: 'VALIDATION_ERROR',
      message: result.error.message,
      fieldErrors: result.error.fieldErrors
    }
  });
}

export function registerSubtaskRoutes(app: FastifyInstance): void {
  app.get<{ Params: { assignmentId: string } }>(
    '/api/assignments/:assignmentId/subtasks',
    async (request, reply) => {
      const subtasks = await listSubtasks(request.student!.studentId, request.params.assignmentId);
      if (subtasks === null) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
      }
      return subtasks;
    }
  );

  app.post<{ Params: { assignmentId: string }; Body: unknown }>(
    '/api/assignments/:assignmentId/subtasks',
    async (request, reply) => {
      const result = await createSubtask(request.student!.studentId, request.params.assignmentId, request.body);
      if (result.kind === 'validation_error') {
        sendValidation(reply, result);
        return;
      }
      if (result.kind === 'not_found') {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
      }
      if (result.kind === 'conflict') {
        return reply.code(409).send({
          error: { code: 'VERSION_CONFLICT', message: 'This subtask changed elsewhere. The latest value is shown.' },
          current: result.current
        });
      }
      if (result.kind === 'deleted') {
        return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Unexpected subtask result.', fieldErrors: {} } });
      }
      return result.subtask;
    }
  );

  app.patch<{ Params: { subtaskId: string }; Body: unknown }>(
    '/api/subtasks/:subtaskId',
    async (request, reply) => {
      const result = await patchSubtask(request.student!.studentId, request.params.subtaskId, request.body);
      if (result.kind === 'validation_error') {
        sendValidation(reply, result);
        return;
      }
      if (result.kind === 'not_found') {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Subtask not found.' } });
      }
      if (result.kind === 'conflict') {
        return reply.code(409).send({
          error: { code: 'VERSION_CONFLICT', message: 'This subtask changed elsewhere. The latest value is shown.' },
          current: result.current
        });
      }
      if (result.kind === 'deleted') {
        return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Unexpected subtask result.', fieldErrors: {} } });
      }
      return result.subtask;
    }
  );

  app.delete<{ Params: { subtaskId: string }; Body: unknown }>(
    '/api/subtasks/:subtaskId',
    async (request, reply) => {
      const result = await deleteSubtask(request.student!.studentId, request.params.subtaskId, request.body);
      if (result.kind === 'validation_error') {
        sendValidation(reply, result);
        return;
      }
      if (result.kind === 'not_found') {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Subtask not found.' } });
      }
      if (result.kind === 'conflict') {
        return reply.code(409).send({
          error: { code: 'VERSION_CONFLICT', message: 'This subtask changed elsewhere. The latest value is shown.' },
          current: result.current
        });
      }
      if (result.kind === 'ok') {
        return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Unexpected subtask result.', fieldErrors: {} } });
      }
      return { deleted: true };
    }
  );
}
