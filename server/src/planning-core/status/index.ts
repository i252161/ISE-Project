import { statusQueries, type PlanningTx, type StatusCurrent } from '../../data-access/index';
import { recalculateStudentPlan } from '../recalculate';
import type { AssignmentPlanningResult, StudentPlanResult } from '../start-by/r1b';

export type AssignmentStatusValue = 'not_started' | 'already_started' | 'finished';

export interface AssignmentStatusResult {
  assignmentId: string;
  status: AssignmentStatusValue;
  submissionStatus: StatusCurrent['submissionStatus'];
  lastActivityAt: string | null;
  version: number;
  planning: AssignmentPlanningResult;
}

type ValidationError = {
  code: 'VALIDATION_ERROR';
  message: string;
  fieldErrors: Record<string, string>;
};

export type AssignmentStatusServiceResult =
  | { kind: 'validation_error'; error: ValidationError }
  | { kind: 'not_found' }
  | { kind: 'version_conflict'; current: StatusCurrent }
  | { kind: 'ok'; result: AssignmentStatusResult };

const STATUS_VALUES: readonly AssignmentStatusValue[] = ['not_started', 'already_started', 'finished'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateStatusBody(body: unknown):
  | { ok: true; status: AssignmentStatusValue; version: number }
  | { ok: false; error: ValidationError } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request body must be a JSON object.',
        fieldErrors: { body: 'Expected a JSON object with status and version.' }
      }
    };
  }
  const record = body as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  if (typeof record.status !== 'string' || !STATUS_VALUES.includes(record.status as AssignmentStatusValue)) {
    fieldErrors.status = 'Choose Not Started, Already Started or Finished.';
  }
  if (typeof record.version !== 'number' || !Number.isInteger(record.version) || record.version < 1) {
    fieldErrors.version = 'A positive integer version is required.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: Object.values(fieldErrors)[0]!, fieldErrors }
    };
  }
  return { ok: true, status: record.status as AssignmentStatusValue, version: record.version as number };
}

/**
 * S-08: the Student's latest status choice wins. Confirming the status the assignment already has
 * changes nothing (FR-09-AC3). Already Started and Finished count as activity (DL-34); Not Started
 * does not. Submission status is never read or written here, so the two stay independent (BR-08).
 */
export async function setAssignmentStatus(params: {
  studentId: string;
  assignmentId: string;
  body: unknown;
}): Promise<AssignmentStatusServiceResult> {
  const validated = validateStatusBody(params.body);
  if (!validated.ok) return { kind: 'validation_error', error: validated.error };
  if (!UUID.test(params.assignmentId)) return { kind: 'not_found' };

  const update = await statusQueries.updateInTransaction<StudentPlanResult | null>({
    studentId: params.studentId,
    assignmentId: params.assignmentId,
    status: validated.status,
    expectedVersion: validated.version,
    recalculate: (tx: PlanningTx) => recalculateStudentPlan(params.studentId, tx)
  });

  if (update.kind === 'not_found') return { kind: 'not_found' };
  if (update.kind === 'version_conflict') return update;

  const planning = update.plan?.assignments.find((item) => item.assignmentId === params.assignmentId);
  if (!planning) return { kind: 'not_found' };
  return {
    kind: 'ok',
    result: {
      assignmentId: update.current.id,
      status: update.current.status,
      submissionStatus: update.current.submissionStatus,
      lastActivityAt: update.current.lastActivityAt,
      version: update.current.version,
      planning
    }
  };
}
