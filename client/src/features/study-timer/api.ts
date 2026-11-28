export type TimerState = 'running' | 'paused' | 'stopped';

export interface TimerSession {
  id: string;
  state: TimerState;
  startedAt: string;
  pausedSeconds: number;
  endedAt: string | null;
  durationSeconds: number | null;
  version: number;
  elapsedSeconds: number;
}

export interface TimerSnapshot {
  activeSession: TimerSession | null;
  totalRecordedSeconds: number;
}

interface ApiErrorPayload {
  error: { code: string; message: string; fieldErrors?: Record<string, string> };
  current?: TimerSession;
  session?: TimerSession;
  totalRecordedSeconds?: number;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init
  });
  const payload = await response.json().catch(() => null) as T | ApiErrorPayload | null;
  if (!response.ok) {
    const error = payload as ApiErrorPayload | null;
    throw Object.assign(new Error(error?.error?.message ?? `Request failed (${response.status}).`), {
      status: response.status,
      code: error?.error?.code,
      payload: error
    });
  }
  return payload as T;
}

function sendVersioned(sessionId: string, action: 'pause' | 'resume' | 'stop', version: number) {
  return request<TimerSnapshot | { session: TimerSession; totalRecordedSeconds: number }>(
    `/api/timer/${encodeURIComponent(sessionId)}/${action}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version })
    }
  );
}

export const fetchStudyTimer = (assignmentId: string) =>
  request<TimerSnapshot>(`/api/assignments/${encodeURIComponent(assignmentId)}/timer`);

export const startStudyTimer = (assignmentId: string) =>
  request<TimerSnapshot>(`/api/assignments/${encodeURIComponent(assignmentId)}/timer/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });

export const pauseStudyTimer = (sessionId: string, version: number) => sendVersioned(sessionId, 'pause', version);
export const resumeStudyTimer = (sessionId: string, version: number) => sendVersioned(sessionId, 'resume', version);
export const stopStudyTimer = (sessionId: string, version: number) => sendVersioned(sessionId, 'stop', version);
