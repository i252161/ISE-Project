export interface AuthStudent {
  studentId: string;
  displayName: string;
  timeZone: string;
  email: string | null;
  isSample: boolean;
}

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors: Record<string, string> = {}
  ) {
    super(message);
  }
}

async function responseError(response: Response): Promise<AuthApiError> {
  let body: { error?: { message?: string; fieldErrors?: Record<string, string> } } = {};
  try {
    body = await response.json() as typeof body;
  } catch {
    // Fall back to the HTTP status when the server did not return JSON.
  }
  return new AuthApiError(
    body.error?.message ?? `Request failed (HTTP ${response.status}).`,
    response.status,
    body.error?.fieldErrors ?? {}
  );
}

async function postStudent(path: string, payload?: Record<string, string>): Promise<AuthStudent> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: payload ? { 'content-type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined
  });
  if (!response.ok) throw await responseError(response);
  const body = await response.json() as { student: AuthStudent };
  return body.student;
}

export async function currentStudent(): Promise<AuthStudent | null> {
  const response = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
  if (response.status === 401) return null;
  if (!response.ok) throw await responseError(response);
  const body = await response.json() as { student: AuthStudent };
  return body.student;
}

export const login = (email: string, password: string) =>
  postStudent('/api/auth/login', { email, password });

export const register = (displayName: string, email: string, password: string) =>
  postStudent('/api/auth/register', { displayName, email, password });

export const startDemoSession = () => postStudent('/api/demo/session');

export async function logout(): Promise<void> {
  const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  if (!response.ok) throw await responseError(response);
}
