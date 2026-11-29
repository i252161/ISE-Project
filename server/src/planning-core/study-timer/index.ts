import { studyTimerQueries, type TimerSessionRecord, type TimerState } from '../../data-access/index';

export interface StudyTimerSession {
  id: string;
  state: TimerState;
  startedAt: string;
  pausedSeconds: number;
  endedAt: string | null;
  durationSeconds: number | null;
  version: number;
  elapsedSeconds: number;
}

export interface StudyTimerSnapshot {
  activeSession: StudyTimerSession | null;
  totalRecordedSeconds: number;
}

export interface StudyTimerDetailSummary extends StudyTimerSnapshot {
  isRunning: boolean;
}

export type StudyTimerResult =
  | { kind: 'ok'; snapshot: StudyTimerSnapshot }
  | { kind: 'stopped'; session: StudyTimerSession; totalRecordedSeconds: number }
  | { kind: 'validation_error'; error: { code: 'VALIDATION_ERROR'; message: string; fieldErrors: Record<string, string> } }
  | { kind: 'not_found' }
  | { kind: 'timer_already_running' }
  | { kind: 'timer_already_paused'; snapshot: StudyTimerSnapshot }
  | { kind: 'version_conflict'; current: StudyTimerSession }
  | { kind: 'state_conflict'; current: StudyTimerSession };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function elapsedSeconds(record: TimerSessionRecord, now: Date): number {
  if (record.state === 'stopped') return record.durationSeconds ?? 0;
  const end = record.state === 'paused' ? record.pausedAt ?? now : now;
  return Math.max(0, Math.floor((end.getTime() - record.startedAt.getTime()) / 1000) - record.pausedSeconds);
}

function toSession(record: TimerSessionRecord, now: Date): StudyTimerSession {
  return {
    id: record.id,
    state: record.state,
    startedAt: record.startedAt.toISOString(),
    pausedSeconds: record.pausedSeconds,
    endedAt: record.endedAt?.toISOString() ?? null,
    durationSeconds: record.durationSeconds,
    version: record.version,
    elapsedSeconds: elapsedSeconds(record, now)
  };
}

function validation(message: string, field: 'version' | 'request') {
  return {
    kind: 'validation_error' as const,
    error: {
      code: 'VALIDATION_ERROR' as const,
      message,
      fieldErrors: { [field]: message }
    }
  };
}

function validVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

async function snapshotFor(studentId: string, assignmentId: string, now: Date): Promise<StudyTimerSnapshot | null> {
  const result = await studyTimerQueries.getForAssignment(studentId, assignmentId);
  if (!result) return null;
  return {
    activeSession: result.activeSession ? toSession(result.activeSession, now) : null,
    totalRecordedSeconds: result.totalRecordedSeconds
  };
}

/** Read-only summary used by E-05's marked timer field. */
export async function getStudyTimerDetailSummary(
  studentId: string,
  assignmentId: string
): Promise<StudyTimerDetailSummary | null> {
  const snapshot = await snapshotFor(studentId, assignmentId, new Date());
  if (!snapshot) return null;
  return { ...snapshot, isRunning: snapshot.activeSession?.state === 'running' };
}

export async function getStudyTimer(studentId: string, assignmentId: string, now: Date): Promise<StudyTimerSnapshot | null> {
  if (!UUID.test(assignmentId)) return null;
  return snapshotFor(studentId, assignmentId, now);
}

export async function startStudyTimer(studentId: string, assignmentId: string, now: Date): Promise<StudyTimerResult> {
  if (!UUID.test(assignmentId)) return { kind: 'not_found' };
  const outcome = await studyTimerQueries.start(studentId, assignmentId, now);
  if (outcome.kind === 'not_found') return { kind: 'not_found' };
  if (outcome.kind === 'already_running') return { kind: 'timer_already_running' };
  if (outcome.kind === 'already_paused') {
    const current = await snapshotFor(studentId, assignmentId, now);
    return current ? { kind: 'timer_already_paused', snapshot: current } : { kind: 'not_found' };
  }
  const snapshot = await snapshotFor(studentId, assignmentId, now);
  return snapshot ? { kind: 'ok', snapshot } : { kind: 'not_found' };
}

type TimerAction = 'pause' | 'resume' | 'stop';

async function currentForAction(
  studentId: string,
  sessionId: string,
  version: unknown,
  now: Date,
  action: TimerAction
): Promise<{ kind: 'ready'; session: TimerSessionRecord; version: number } | StudyTimerResult> {
  if (!UUID.test(sessionId)) return { kind: 'not_found' };
  if (!validVersion(version)) return validation('A positive integer version is required.', 'version');
  const current = await studyTimerQueries.findForStudent(studentId, sessionId);
  if (!current) return { kind: 'not_found' };
  if (current.version !== version) return { kind: 'version_conflict', current: toSession(current, now) };
  const allowed = action === 'pause'
    ? current.state === 'running'
    : action === 'resume'
      ? current.state === 'paused'
      : current.state === 'running' || current.state === 'paused';
  if (!allowed) return { kind: 'state_conflict', current: toSession(current, now) };
  return { kind: 'ready', session: current, version };
}

async function refreshed(studentId: string, assignmentId: string, now: Date): Promise<StudyTimerResult> {
  const snapshot = await snapshotFor(studentId, assignmentId, now);
  return snapshot ? { kind: 'ok', snapshot } : { kind: 'not_found' };
}

async function resolveFailedWrite(
  studentId: string,
  sessionId: string,
  version: number,
  now: Date
): Promise<StudyTimerResult> {
  const latest = await studyTimerQueries.findForStudent(studentId, sessionId);
  if (!latest) return { kind: 'not_found' };
  return latest.version !== version
    ? { kind: 'version_conflict', current: toSession(latest, now) }
    : { kind: 'state_conflict', current: toSession(latest, now) };
}

export async function pauseStudyTimer(
  studentId: string,
  sessionId: string,
  version: unknown,
  now: Date
): Promise<StudyTimerResult> {
  const current = await currentForAction(studentId, sessionId, version, now, 'pause');
  if (current.kind !== 'ready') return current;
  const updated = await studyTimerQueries.pause(studentId, sessionId, current.version, now);
  if (!updated) return resolveFailedWrite(studentId, sessionId, current.version, now);
  return refreshed(studentId, updated.assignmentId, now);
}

export async function resumeStudyTimer(
  studentId: string,
  sessionId: string,
  version: unknown,
  now: Date
): Promise<StudyTimerResult> {
  const current = await currentForAction(studentId, sessionId, version, now, 'resume');
  if (current.kind !== 'ready') return current;
  const openPause = current.session.pausedAt
    ? Math.max(0, Math.floor((now.getTime() - current.session.pausedAt.getTime()) / 1000))
    : 0;
  const updated = await studyTimerQueries.resume(
    studentId,
    sessionId,
    current.version,
    current.session.pausedSeconds + openPause,
    now
  );
  if (updated?.kind === 'conflict') return { kind: 'timer_already_running' };
  if (!updated) return resolveFailedWrite(studentId, sessionId, current.version, now);
  return refreshed(studentId, updated.session.assignmentId, now);
}

export async function stopStudyTimer(
  studentId: string,
  sessionId: string,
  version: unknown,
  now: Date
): Promise<StudyTimerResult> {
  const current = await currentForAction(studentId, sessionId, version, now, 'stop');
  if (current.kind !== 'ready') return current;
  const openPause = current.session.state === 'paused' && current.session.pausedAt
    ? Math.max(0, Math.floor((now.getTime() - current.session.pausedAt.getTime()) / 1000))
    : 0;
  const pausedSeconds = current.session.pausedSeconds + openPause;
  const elapsed = Math.max(0, Math.floor((now.getTime() - current.session.startedAt.getTime()) / 1000) - pausedSeconds);
  const saved = await studyTimerQueries.stop(
    studentId,
    sessionId,
    current.version,
    now,
    elapsed,
    pausedSeconds
  );
  if (!saved) return resolveFailedWrite(studentId, sessionId, current.version, now);
  const summary = await studyTimerQueries.getForAssignment(studentId, saved.assignmentId);
  if (!summary) return { kind: 'not_found' };
  return {
    kind: 'stopped',
    session: toSession(saved, now),
    totalRecordedSeconds: summary.totalRecordedSeconds
  };
}
