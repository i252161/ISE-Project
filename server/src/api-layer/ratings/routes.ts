import type { FastifyInstance } from 'fastify';
import { listCourses, saveCourseRating } from '../../planning-core/index';

export function registerCourseRatingRoutes(app: FastifyInstance): void {
  app.get('/api/courses', async (request) => {
    return { courses: await listCourses(request.student!.studentId) };
  });

  app.put<{ Params: { courseId: string }; Body: unknown }>(
    '/api/courses/:courseId/rating',
    async (request, reply) => {
      const result = await saveCourseRating(request.student!.studentId, request.params.courseId, request.body);
      if (result.kind === 'validation_error') {
        return reply.code(400).send({ error: result.error });
      }
      if (result.kind === 'not_found') {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Course not found.' } });
      }
      return { courseId: result.courseId, rating: result.rating, ratingLabel: result.ratingLabel };
    }
  );
}
