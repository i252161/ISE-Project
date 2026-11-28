import type { Pool } from 'pg';

export type TimerState = 'running' | 'paused' | 'stopped';

export interface TimerSessionRecord {
  id: string;
  studentId: string;
  assignmentId: string;
  state: TimerState;
  startedAt: Date;
  pausedAt: Date | null;
  pausedSeconds: number;
  endedAt: Date | null;
  durationSeconds: number | null;
  version: number;
}

interface TimerSessionRow {
  id: string;
  student_id: string;
  assignment_id: string;
  state: TimerState;
  started_at: Date;
  paused_at: Date | null;
  paused_seconds: number;
  ended_at: Date | null;
  duration_seconds: number | null;
  version: number;
}

interface AssignmentTimerRow {
  active_id: string | null;
  active_student_id: string | null;
  active_assignment_id: string | null;
  active_state: TimerState | null;
  active_started_at: Date | null;
  active_paused_at: Date | null;
  active_paused_seconds: number | null;
  active_ended_at: Date | null;
  active_duration_seconds: number | null;
  active_version: number | null;
  total_recorded_seconds: number;
}

function toSession(row: TimerSessionRow): TimerSessionRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    assignmentId: row.assignment_id,
    state: row.state,
    startedAt: row.started_at,
    pausedAt: row.paused_at,
    pausedSeconds: row.paused_seconds,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    version: row.version
  };
}

function isRunningTimerConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const dbError = error as { code?: string; constraint?: string };
  return dbError.code === '23505' && dbError.constraint === 'one_running_timer_per_student';
}

export function createStudyTimerQueries(getPool: () => Pool) {
  return {
    async getForAssignment(studentId: string, assignmentId: string): Promise<{
      activeSession: TimerSessionRecord | null;
      totalRecordedSeconds: number;
    } | null> {
      const result = await getPool().query<AssignmentTimerRow>(
        `SELECT active.id AS active_id,
                active.student_id AS active_student_id,
                active.assignment_id AS active_assignment_id,
                active.state AS active_state,
                active.started_at AS active_started_at,
                active.paused_at AS active_paused_at,
                active.paused_seconds AS active_paused_seconds,
                active.ended_at AS active_ended_at,
                active.duration_seconds AS active_duration_seconds,
                active.version AS active_version,
                COALESCE(total.seconds, 0)::integer AS total_recorded_seconds
           FROM assignments a
           LEFT JOIN LATERAL (
             SELECT s.id, s.student_id, s.assignment_id, s.state, s.started_at, s.paused_at,
                    s.paused_seconds, s.ended_at, s.duration_seconds, s.version
               FROM study_timer_sessions s
              WHERE s.student_id = a.student_id
                AND s.assignment_id = a.id
                AND s.state IN ('running', 'paused')
              ORDER BY s.updated_at DESC, s.started_at DESC, s.id DESC
              LIMIT 1
           ) active ON true
           LEFT JOIN LATERAL (
             SELECT COALESCE(SUM(s.duration_seconds), 0) AS seconds
               FROM study_timer_sessions s
              WHERE s.student_id = a.student_id
                AND s.assignment_id = a.id
                AND s.state = 'stopped'
           ) total ON true
          WHERE a.id = $1 AND a.student_id = $2`,
        [assignmentId, studentId]
      );
      const row = result.rows[0];
      if (!row) return null;
      const activeSession = row.active_id === null ? null : toSession({
        id: row.active_id,
        student_id: row.active_student_id!,
        assignment_id: row.active_assignment_id!,
        state: row.active_state!,
        started_at: row.active_started_at!,
        paused_at: row.active_paused_at,
        paused_seconds: row.active_paused_seconds!,
        ended_at: row.active_ended_at,
        duration_seconds: row.active_duration_seconds,
        version: row.active_version!
      });
      return { activeSession, totalRecordedSeconds: Number(row.total_recorded_seconds) };
    },

    async findForStudent(studentId: string, sessionId: string): Promise<TimerSessionRecord | null> {
      const result = await getPool().query<TimerSessionRow>(
        `SELECT s.id, s.student_id, s.assignment_id, s.state, s.started_at, s.paused_at,
                s.paused_seconds, s.ended_at, s.duration_seconds, s.version
           FROM study_timer_sessions s
           JOIN assignments a ON a.id = s.assignment_id
          WHERE s.id = $1 AND s.student_id = $2 AND a.student_id = $2`,
        [sessionId, studentId]
      );
      const row = result.rows[0];
      return row ? toSession(row) : null;
    },

    async start(studentId: string, assignmentId: string, startedAt: Date): Promise<
      | { kind: 'started'; session: TimerSessionRecord }
      | { kind: 'not_found' }
      | { kind: 'already_running' }
      | { kind: 'already_paused' }
    > {
      try {
        const result = await getPool().query<TimerSessionRow>(
          `INSERT INTO study_timer_sessions (student_id, assignment_id, state, started_at, updated_at)
           SELECT $1, a.id, 'running', $3, $3
             FROM assignments a
            WHERE a.id = $2 AND a.student_id = $1
              AND NOT EXISTS (
                SELECT 1 FROM study_timer_sessions s
                 WHERE s.assignment_id = a.id AND s.state IN ('running', 'paused')
              )
           RETURNING id, student_id, assignment_id, state, started_at, paused_at,
                     paused_seconds, ended_at, duration_seconds, version`,
          [studentId, assignmentId, startedAt]
        );
        const row = result.rows[0];
        if (row) return { kind: 'started', session: toSession(row) };
      } catch (error) {
        if (isRunningTimerConflict(error)) return { kind: 'already_running' };
        throw error;
      }
      const existing = await getPool().query<{ state: TimerState | null }>(
        `SELECT (SELECT s.state FROM study_timer_sessions s
                  WHERE s.assignment_id = a.id AND s.state IN ('running', 'paused')
                  ORDER BY s.updated_at DESC LIMIT 1) AS state
           FROM assignments a
          WHERE a.id = $1 AND a.student_id = $2`,
        [assignmentId, studentId]
      );
      const found = existing.rows[0];
      if (!found) return { kind: 'not_found' };
      if (found.state === 'paused') return { kind: 'already_paused' };
      return { kind: 'already_running' };
    },

    async pause(studentId: string, sessionId: string, version: number, now: Date): Promise<TimerSessionRecord | null> {
      const result = await getPool().query<TimerSessionRow>(
        `UPDATE study_timer_sessions s
            SET state = 'paused', paused_at = $4, version = s.version + 1, updated_at = $4
           FROM assignments a
          WHERE s.id = $1 AND s.student_id = $2 AND a.id = s.assignment_id AND a.student_id = $2
            AND s.version = $3 AND s.state = 'running'
          RETURNING s.id, s.student_id, s.assignment_id, s.state, s.started_at, s.paused_at,
                    s.paused_seconds, s.ended_at, s.duration_seconds, s.version`,
        [sessionId, studentId, version, now]
      );
      const row = result.rows[0];
      return row ? toSession(row) : null;
    },

    async resume(
      studentId: string,
      sessionId: string,
      version: number,
      pausedSeconds: number,
      now: Date
    ): Promise<{ kind: 'resumed'; session: TimerSessionRecord } | { kind: 'conflict' } | null> {
      try {
        const result = await getPool().query<TimerSessionRow>(
          `UPDATE study_timer_sessions s
              SET state = 'running', paused_at = NULL, paused_seconds = $4,
                  version = s.version + 1, updated_at = $5
             FROM assignments a
            WHERE s.id = $1 AND s.student_id = $2 AND a.id = s.assignment_id AND a.student_id = $2
              AND s.version = $3 AND s.state = 'paused'
            RETURNING s.id, s.student_id, s.assignment_id, s.state, s.started_at, s.paused_at,
                      s.paused_seconds, s.ended_at, s.duration_seconds, s.version`,
          [sessionId, studentId, version, pausedSeconds, now]
        );
        const row = result.rows[0];
        return row ? { kind: 'resumed', session: toSession(row) } : null;
      } catch (error) {
        if (isRunningTimerConflict(error)) return { kind: 'conflict' };
        throw error;
      }
    },

    async stop(
      studentId: string,
      sessionId: string,
      version: number,
      now: Date,
      durationSeconds: number,
      pausedSeconds: number
    ): Promise<TimerSessionRecord | null> {
      const result = await getPool().query<TimerSessionRow>(
        `UPDATE study_timer_sessions s
            SET state = 'stopped', paused_at = NULL, paused_seconds = $6,
                ended_at = $4, duration_seconds = $5, version = s.version + 1, updated_at = $4
           FROM assignments a
          WHERE s.id = $1 AND s.student_id = $2 AND a.id = s.assignment_id AND a.student_id = $2
            AND s.version = $3 AND s.state IN ('running', 'paused')
          RETURNING s.id, s.student_id, s.assignment_id, s.state, s.started_at, s.paused_at,
                    s.paused_seconds, s.ended_at, s.duration_seconds, s.version`,
        [sessionId, studentId, version, now, durationSeconds, pausedSeconds]
      );
      const row = result.rows[0];
      return row ? toSession(row) : null;
    }
  };
}
