export interface Subtask {
  id: string;
  title: string;
  isCompleted: boolean;
  position: number;
  version: number;
}

export interface ApiError {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
}

export interface ConflictPayload {
  error: ApiError;
  current: Subtask;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init
  });
  const payload = await response.json().catch(() => null) as T | ConflictPayload | { error: ApiError } | null;
  if (!response.ok) {
    const error = payload as ConflictPayload | { error: ApiError };
    throw Object.assign(new Error(error?.error?.message ?? `Request failed (${response.status}).`), {
      status: response.status,
      payload: error
    });
  }
  return payload as T;
}

export const fetchSubtasks = (assignmentId: string) =>
  request<Subtask[]>(`/api/assignments/${encodeURIComponent(assignmentId)}/subtasks`);

export const createSubtask = (assignmentId: string, title: string) =>
  request<Subtask>(`/api/assignments/${encodeURIComponent(assignmentId)}/subtasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title })
  });

export const patchSubtask = (subtaskId: string, body: { title?: string; isCompleted?: boolean; version: number }) =>
  request<Subtask>(`/api/subtasks/${encodeURIComponent(subtaskId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

export const deleteSubtask = (subtaskId: string, version: number) =>
  request<{ deleted: true }>(`/api/subtasks/${encodeURIComponent(subtaskId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version })
  });
