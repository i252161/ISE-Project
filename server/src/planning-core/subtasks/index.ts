import { subtaskQueries } from '../../data-access/index';

export interface Subtask {
  id: string;
  title: string;
  isCompleted: boolean;
  position: number;
  version: number;
}

export type SubtaskResult =
  | { kind: 'validation_error'; error: { code: 'VALIDATION_ERROR'; message: string; fieldErrors: Record<string, string> } }
  | { kind: 'not_found' }
  | { kind: 'conflict'; current: Subtask }
  | { kind: 'ok'; subtask: Subtask }
  | { kind: 'deleted' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toSubtask(record: {
  id: string;
  title: string;
  isCompleted: boolean;
  position: number;
  version: number;
}): Subtask {
  return {
    id: record.id,
    title: record.title,
    isCompleted: record.isCompleted,
    position: record.position,
    version: record.version
  };
}

function validation(message: string, fieldErrors: Record<string, string>) {
  return {
    kind: 'validation_error' as const,
    error: { code: 'VALIDATION_ERROR' as const, message, fieldErrors }
  };
}

export function validateTitle(value: unknown):
  | { ok: true; title: string }
  | { ok: false; error: SubtaskResult } {
  if (typeof value !== 'string') {
    return {
      ok: false,
      error: validation('Enter a subtask title.', { title: 'Enter 1 to 200 characters.' })
    };
  }
  const title = value.trim();
  if (title.length < 1 || title.length > 200) {
    return {
      ok: false,
      error: validation('Enter a subtask title.', { title: 'Enter 1 to 200 characters.' })
    };
  }
  return { ok: true, title };
}

export function validateVersion(value: unknown):
  | { ok: true; version: number }
  | { ok: false; error: SubtaskResult } {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return {
      ok: false,
      error: validation('A valid version is required.', { version: 'Enter the current integer version.' })
    };
  }
  return { ok: true, version: value };
}

export async function listSubtasks(studentId: string, assignmentId: string): Promise<Subtask[] | null> {
  if (!UUID.test(assignmentId)) return null;
  const rows = await subtaskQueries.listForAssignment(studentId, assignmentId);
  return rows ? rows.map(toSubtask) : null;
}

export async function createSubtask(studentId: string, assignmentId: string, body: unknown): Promise<SubtaskResult> {
  if (!UUID.test(assignmentId)) return { kind: 'not_found' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return validation('Request body must be a JSON object.', { title: 'Enter 1 to 200 characters.' });
  }
  const record = body as Record<string, unknown>;
  const titleResult = validateTitle(record.title);
  if (!titleResult.ok) return titleResult.error;

  const created = await subtaskQueries.create(studentId, assignmentId, titleResult.title);
  return created ? { kind: 'ok', subtask: toSubtask(created) } : { kind: 'not_found' };
}

export async function patchSubtask(studentId: string, subtaskId: string, body: unknown): Promise<SubtaskResult> {
  if (!UUID.test(subtaskId)) return { kind: 'not_found' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return validation('Request body must be a JSON object.', { version: 'Enter the current integer version.' });
  }

  const record = body as Record<string, unknown>;
  const versionResult = validateVersion(record.version);
  if (!versionResult.ok) return versionResult.error;
  if (!Object.prototype.hasOwnProperty.call(record, 'title') &&
      !Object.prototype.hasOwnProperty.call(record, 'isCompleted')) {
    return validation('Provide a title or completion state.', { title: 'Provide a title or isCompleted.' });
  }

  const current = await subtaskQueries.findForStudent(studentId, subtaskId);
  if (!current) return { kind: 'not_found' };

  let title = current.title;
  if (Object.prototype.hasOwnProperty.call(record, 'title')) {
    const titleResult = validateTitle(record.title);
    if (!titleResult.ok) return titleResult.error;
    title = titleResult.title;
  }

  let isCompleted = current.isCompleted;
  if (Object.prototype.hasOwnProperty.call(record, 'isCompleted')) {
    if (typeof record.isCompleted !== 'boolean') {
      return validation('isCompleted must be true or false.', { isCompleted: 'Enter true or false.' });
    }
    isCompleted = record.isCompleted;
  }

  const outcome = await subtaskQueries.patch(
    subtaskId,
    versionResult.version,
    title,
    isCompleted,
    new Date().toISOString()
  );
  if (outcome === 'stale') {
    const latest = await subtaskQueries.findForStudent(studentId, subtaskId);
    if (!latest) return { kind: 'not_found' };
    return { kind: 'conflict', current: toSubtask(latest) };
  }

  const saved = await subtaskQueries.findForStudent(studentId, subtaskId);
  return saved ? { kind: 'ok', subtask: toSubtask(saved) } : { kind: 'not_found' };
}

export async function deleteSubtask(studentId: string, subtaskId: string, body: unknown): Promise<SubtaskResult> {
  if (!UUID.test(subtaskId)) return { kind: 'not_found' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return validation('Request body must be a JSON object.', { version: 'Enter the current integer version.' });
  }
  const record = body as Record<string, unknown>;
  const versionResult = validateVersion(record.version);
  if (!versionResult.ok) return versionResult.error;

  const current = await subtaskQueries.findForStudent(studentId, subtaskId);
  if (!current) return { kind: 'not_found' };

  const outcome = await subtaskQueries.remove(subtaskId, versionResult.version);
  if (outcome === 'stale') {
    const latest = await subtaskQueries.findForStudent(studentId, subtaskId);
    if (!latest) return { kind: 'not_found' };
    return { kind: 'conflict', current: toSubtask(latest) };
  }
  return { kind: 'deleted' };
}
