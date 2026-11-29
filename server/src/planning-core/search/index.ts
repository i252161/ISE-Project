import { listAssignments, type AssignmentListItem } from '../assignments/index';

/**
 * S-16 search, filter and sort for GET /api/assignments (api-contract.md §4, FR-17).
 *
 * - `q` matches any part of the title, ignoring letter case (FR-17-E3).
 * - All filters combine (AND, FR-17-E2).
 * - `deadlineFrom` / `deadlineTo` include both end dates (DL-41) and use the applicable deadline,
 *   the one planning uses. Undated assignments are left out of a range filter (FR-17-E4).
 * - `submissionStatus=unavailable` is its own value, never "not_submitted" (FR-17-E7).
 * - Sorting is by deadline, undated last (the E-05 order, `compareByDeadline`).
 * The list comes from E-05's `listAssignments`, which only reads the signed-in Student's rows.
 */

export type SubmissionStatusFilter = 'submitted' | 'not_submitted' | 'unavailable';

export interface AssignmentFilters {
  q: string;
  courseId: string | null;
  submissionStatus: SubmissionStatusFilter | null;
  deadlineFrom: string | null;
  deadlineTo: string | null;
}

export interface SearchValidationError {
  code: 'VALIDATION_ERROR';
  message: string;
  fieldErrors: Record<string, string>;
}

export type SearchAssignmentsResult =
  | { kind: 'ok'; assignments: AssignmentListItem[]; filters: AssignmentFilters; sort: 'deadline' }
  | { kind: 'validation_error'; error: SearchValidationError };

const SUBMISSION_VALUES: readonly SubmissionStatusFilter[] = ['submitted', 'not_submitted', 'unavailable'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_QUERY_LENGTH = 200;
const KNOWN_PARAMS = ['q', 'courseId', 'submissionStatus', 'deadlineFrom', 'deadlineTo', 'sort'];

function isRealDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day;
}

/** Reads one query parameter. A repeated parameter (an array) is an error, an empty one means "not set". */
function single(query: Record<string, unknown>, name: string, fieldErrors: Record<string, string>): string | null {
  const value = query[name];
  if (value === undefined) return null;
  if (typeof value !== 'string') {
    fieldErrors[name] = 'Give this filter only once.';
    return null;
  }
  return value.trim() === '' ? null : value.trim();
}

export function validateSearchQuery(query: unknown):
  | { ok: true; filters: AssignmentFilters }
  | { ok: false; error: SearchValidationError } {
  const record = query && typeof query === 'object' ? (query as Record<string, unknown>) : {};
  const fieldErrors: Record<string, string> = {};

  const q = single(record, 'q', fieldErrors) ?? '';
  if (q.length > MAX_QUERY_LENGTH) {
    fieldErrors.q = `Search text can be at most ${MAX_QUERY_LENGTH} characters.`;
  }

  const courseId = single(record, 'courseId', fieldErrors);
  if (courseId !== null && !UUID.test(courseId)) {
    fieldErrors.courseId = 'Choose a course from the list.';
  }

  const submissionStatus = single(record, 'submissionStatus', fieldErrors);
  if (submissionStatus !== null && !SUBMISSION_VALUES.includes(submissionStatus as SubmissionStatusFilter)) {
    fieldErrors.submissionStatus = 'Choose Submitted, Not submitted or Unavailable.';
  }

  const deadlineFrom = single(record, 'deadlineFrom', fieldErrors);
  if (deadlineFrom !== null && !isRealDay(deadlineFrom)) {
    fieldErrors.deadlineFrom = 'Enter a real date as YYYY-MM-DD.';
  }
  const deadlineTo = single(record, 'deadlineTo', fieldErrors);
  if (deadlineTo !== null && !isRealDay(deadlineTo)) {
    fieldErrors.deadlineTo = 'Enter a real date as YYYY-MM-DD.';
  }
  if (
    deadlineFrom !== null && deadlineTo !== null &&
    !fieldErrors.deadlineFrom && !fieldErrors.deadlineTo &&
    deadlineTo < deadlineFrom
  ) {
    fieldErrors.deadlineTo = 'The end date is before the start date. Choose an end date on or after the start date.';
  }

  const sort = single(record, 'sort', fieldErrors);
  if (sort !== null && sort !== 'deadline') {
    fieldErrors.sort = 'Only sorting by deadline is available.';
  }

  for (const name of Object.keys(record)) {
    if (!KNOWN_PARAMS.includes(name)) fieldErrors[name] = 'Unknown filter.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: Object.values(fieldErrors)[0]!, fieldErrors }
    };
  }
  return {
    ok: true,
    filters: {
      q,
      courseId,
      submissionStatus: submissionStatus as SubmissionStatusFilter | null,
      deadlineFrom,
      deadlineTo
    }
  };
}

/** True when the assignment matches every active filter (FR-17-AC5). */
export function matchesFilters(item: AssignmentListItem, filters: AssignmentFilters): boolean {
  if (filters.q !== '' && !item.title.toLocaleLowerCase().includes(filters.q.toLocaleLowerCase())) {
    return false;
  }
  if (filters.courseId !== null && item.course.id.toLowerCase() !== filters.courseId.toLowerCase()) {
    return false;
  }
  if (filters.submissionStatus !== null && item.submissionStatus !== filters.submissionStatus) {
    return false;
  }
  if (filters.deadlineFrom !== null || filters.deadlineTo !== null) {
    const deadline = item.applicableDeadline;
    if (deadline === null) return false;
    if (filters.deadlineFrom !== null && deadline < filters.deadlineFrom) return false;
    if (filters.deadlineTo !== null && deadline > filters.deadlineTo) return false;
  }
  return true;
}

export async function searchAssignments(studentId: string, query: unknown): Promise<SearchAssignmentsResult> {
  const validated = validateSearchQuery(query);
  if (!validated.ok) return { kind: 'validation_error', error: validated.error };
  // listAssignments already sorts by deadline, undated last; filtering keeps that order.
  const all = await listAssignments(studentId);
  return {
    kind: 'ok',
    assignments: all.filter((item) => matchesFilters(item, validated.filters)),
    filters: validated.filters,
    sort: 'deadline'
  };
}
