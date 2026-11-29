import type { FastifyInstance } from 'fastify';
import { assignments, searchAssignments } from '../../planning-core/index';

/**
 * E-05 read-only routes (api-contract.md §4). The Student always comes from the session.
 * S-16 adds search, filters and sort to GET /api/assignments here (planning-core/search).
 */
export function registerAssignmentRoutes(app: FastifyInstance): void {
  app.get('/api/assignments', async (request, reply) => {
    // [S-16] search, filters and sort (api-contract.md §4)
    const result = await searchAssignments(request.student!.studentId, request.query);
    if (result.kind === 'validation_error') {
      return reply.code(400).send({ error: result.error });
    }
    return { assignments: result.assignments, filters: result.filters, sort: result.sort };
  });

  app.get<{ Params: { assignmentId: string } }>('/api/assignments/:assignmentId', async (request, reply) => {
    const detail = await assignments.getAssignmentDetail(request.student!.studentId, request.params.assignmentId);
    if (!detail) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
    }
    return detail;
  });
}
