import { manualDeadlineQueries, type ManualDeadlineCurrent, type ManualDeadlineUpdateResult, type PlanningTx } from '../../data-access/index';
import { todayInKarachi } from '../availability/index';
import { recalculateStudentPlan } from '../recalculate';
import type { AssignmentPlanningResult, StudentPlanResult } from '../start-by/r1b';

export interface StudentDeadlineResult {
  studentDeadline: string;
  applicableDeadline: string;
  version: number;
  planning: AssignmentPlanningResult;
}

export type StudentDeadlineServiceResult =
  | { kind: 'validation_error'; error: { code: 'VALIDATION_ERROR'; message: string; fieldErrors: Record<string, string> } }
  | { kind: 'not_found' }
  | { kind: 'version_conflict'; current: ManualDeadlineCurrent }
  | { kind: 'official_deadline_present'; current: ManualDeadlineCurrent }
  | { kind: 'ok'; result: StudentDeadlineResult };

interface ValidBody {
  deadline: string;
  version: number;
}

type ValidationErrorResult = Extract<StudentDeadlineServiceResult, { kind: 'validation_error' }>;

function invalid(message: string, field: 'deadline' | 'version'): ValidationErrorResult {
  return {
    kind: 'validation_error',
    error: { code: 'VALIDATION_ERROR', message, fieldErrors: { [field]: message } }
  };
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateBody(body: unknown): ValidBody | ValidationErrorResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return invalid('Provide a deadline in YYYY-MM-DD format and the current assignment version.', 'deadline');
  }
  const record = body as Record<string, unknown>;
  if (!validDate(record.deadline)) {
    return invalid('Enter a valid deadline in YYYY-MM-DD format. A blank deadline cannot be saved.', 'deadline');
  }
  if (typeof record.version !== 'number' || !Number.isInteger(record.version) || record.version < 1) {
    return invalid('A positive integer version is required.', 'version');
  }
  return { deadline: record.deadline, version: record.version };
}

function isValidationError(value: ValidBody | ValidationErrorResult): value is ValidationErrorResult {
  return 'kind' in value;
}

export function validateStudentDeadlineBody(body: unknown):
  | { ok: true; deadline: string; version: number }
  | { ok: false; error: { code: 'VALIDATION_ERROR'; message: string; fieldErrors: Record<string, string> } } {
  const result = validateBody(body);
  if (isValidationError(result)) return { ok: false, error: result.error };
  return { ok: true, deadline: result.deadline, version: result.version };
}

export async function setStudentDeadline(params: {
  studentId: string;
  assignmentId: string;
  body: unknown;
  now: Date;
}): Promise<StudentDeadlineServiceResult> {
  const validated = validateBody(params.body);
  if (isValidationError(validated)) return validated;
  const today = todayInKarachi(params.now);
  if (validated.deadline < today) {
    return invalid('Choose today or a future date. Past deadlines are not allowed.', 'deadline');
  }

  const update = await manualDeadlineQueries.updateInTransaction<StudentPlanResult | null>({
    studentId: params.studentId,
    assignmentId: params.assignmentId,
    deadline: validated.deadline,
    expectedVersion: validated.version,
    recalculate: (tx: PlanningTx) => recalculateStudentPlan(params.studentId, tx)
  });
  return toServiceResult(update, validated.deadline, params.assignmentId);
}

function toServiceResult(
  update: ManualDeadlineUpdateResult<StudentPlanResult | null>,
  deadline: string,
  assignmentId: string
): StudentDeadlineServiceResult {
  if (update.kind === 'not_found') return { kind: 'not_found' };
  if (update.kind === 'version_conflict') return update;
  if (update.kind === 'official_deadline_present') return update;
  const planning = update.plan?.assignments.find((item) => item.assignmentId === assignmentId);
  if (!planning) return { kind: 'not_found' };
  return {
    kind: 'ok',
    result: {
      studentDeadline: deadline,
      applicableDeadline: update.current.officialDeadline ?? update.current.studentDeadline ?? deadline,
      version: update.current.version,
      planning
    }
  };
}
