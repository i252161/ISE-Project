import type { Status, SubmissionStatus } from '../assignments/api';

export interface StatusSnapshot {
  status: Status;
  submissionStatus: SubmissionStatus;
  lastActivityAt: string | null;
  version: number;
}

export interface StatusResponse extends StatusSnapshot {
  assignmentId: string;
  planning: { state: string; startBy: string | null; shortageHours: number; message: string };
}

interface ErrorBody {
  error?: { code?: string; message?: string };
  current?: StatusSnapshot;
}

export class StatusError extends Error {
  constructor(message: string, readonly code?: string, readonly current?: StatusSnapshot) {
    super(message);
  }
}

export async function saveStatus(assignmentId: string, status: Status, version: number): Promise<StatusResponse> {
  const response = await fetch(`/api/assignments/${encodeURIComponent(assignmentId)}/status`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status, version })
  });
  const body = (await response.json().catch(() => ({}))) as StatusResponse | ErrorBody;
  if (!response.ok) {
    const failure = body as ErrorBody;
    throw new StatusError(
      failure.error?.message ?? `The server answered ${response.status}.`,
      failure.error?.code,
      failure.current
    );
  }
  return body as StatusResponse;
}
