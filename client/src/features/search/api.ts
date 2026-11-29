import type { AssignmentListItem, SubmissionStatus } from '../assignments/api';

/** S-16 filters for GET /api/assignments (api-contract.md §4). Empty strings mean "not set". */
export interface SearchFilters {
  q: string;
  courseId: string;
  submissionStatus: '' | SubmissionStatus;
  deadlineFrom: string;
  deadlineTo: string;
}

export const NO_FILTERS: SearchFilters = { q: '', courseId: '', submissionStatus: '', deadlineFrom: '', deadlineTo: '' };

export function hasActiveFilters(filters: SearchFilters): boolean {
  return Object.values(filters).some((value) => value.trim() !== '');
}

export class SearchError extends Error {
  constructor(message: string, readonly fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

export async function searchAssignments(filters: SearchFilters): Promise<AssignmentListItem[]> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value.trim() !== '') params.set(name, value.trim());
  }
  params.set('sort', 'deadline');
  const response = await fetch(`/api/assignments?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
  const body = (await response.json().catch(() => ({}))) as {
    assignments?: AssignmentListItem[];
    error?: { message?: string; fieldErrors?: Record<string, string> };
  };
  if (!response.ok) {
    throw new SearchError(body.error?.message ?? `The server answered ${response.status}.`, body.error?.fieldErrors);
  }
  return body.assignments ?? [];
}
