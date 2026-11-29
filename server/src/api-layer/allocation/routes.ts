import type { FastifyInstance } from 'fastify';
import { getAssignmentAllocation, recalculateStudentPlan, saveAssignmentAllocation } from '../../planning-core/index';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerAllocationRoutes(app: FastifyInstance): void {
  app.get<{ Params: { assignmentId: string } }>('/api/assignments/:assignmentId/allocation', async (request, reply) => {
    const { assignmentId } = request.params;
    if (!UUID_REGEX.test(assignmentId)) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    }
    const allocation = await getAssignmentAllocation(request.student!.studentId, assignmentId);
    if (!allocation) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    return allocation;
  });

  app.put<{ Params: { assignmentId: string; date: string } }>('/api/assignments/:assignmentId/allocation/:date', async (request, reply) => {
    const { assignmentId, date } = request.params;
    if (!UUID_REGEX.test(assignmentId)) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    }
    const result = await saveAssignmentAllocation({
      studentId: request.student!.studentId,
      assignmentId,
      date,
      body: request.body,
      recalculate: recalculateStudentPlan
    });
    if (result.kind === 'validation_error') return reply.code(400).send({ error: result.error });
    if (result.kind === 'not_found') return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    if (result.kind === 'version_conflict') {
      return reply.code(409).send({ error: { code: 'VERSION_CONFLICT', message: 'This allocation was changed somewhere else. The latest values are shown.' }, current: result.current });
    }
    if (result.kind === 'over_capacity') {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: `This day has only ${result.availableHours} h available after other overrides.` } });
    }
    return result;
  });
}
