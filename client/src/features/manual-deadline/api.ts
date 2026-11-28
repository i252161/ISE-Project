export interface ManualDeadlinePlanning {
  state: string;
  startBy: string | null;
  shortageHours: number;
  message: string;
}

export interface ManualDeadlineResponse {
  studentDeadline: string;
  applicableDeadline: string;
  version: number;
  planning: ManualDeadlinePlanning;
}

interface ErrorBody {
  error?: { code?: string; message?: string; fieldErrors?: Record<string, string> };
  current?: { studentDeadline?: string | null; version?: number };
}

export class ManualDeadlineError extends Error {
  constructor(message: string, readonly code?: string, readonly current?: ErrorBody['current']) {
    super(message);
  }
}

export async function saveStudentDeadline(
  assignmentId: string,
  deadline: string,
  version: number
): Promise<ManualDeadlineResponse> {
  const response = await fetch(`/api/assignments/${encodeURIComponent(assignmentId)}/student-deadline`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ deadline, version })
  });
  const body = await response.json() as ManualDeadlineResponse | ErrorBody;
  if (!response.ok) {
    const errorBody = body as ErrorBody;
    throw new ManualDeadlineError(
      errorBody.error?.message ?? `The server answered ${response.status}.`,
      errorBody.error?.code,
      errorBody.current
    );
  }
  return body as ManualDeadlineResponse;
}
