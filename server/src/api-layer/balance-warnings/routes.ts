import type { FastifyInstance } from 'fastify';
import { getBalanceWarnings } from '../../planning-core/index';

export interface BalanceWarningRouteOptions {
  clock?: () => Date;
}

export function registerBalanceWarningRoutes(
  app: FastifyInstance,
  options: BalanceWarningRouteOptions = {}
): void {
  app.get('/api/warnings', async (request) => {
    const now = options.clock ? options.clock() : new Date();
    return {
      warnings: await getBalanceWarnings(request.student!.studentId, now)
    };
  });
}
