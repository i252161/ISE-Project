import type { Pool } from 'pg';
import type { PlanningTx } from '../start-by/queries';

export type AssignmentStatus = 'not_started' | 'already_started' | 'finished';

export interface StatusCurrent {
  id: string;
  status: AssignmentStatus;
  submissionStatus: 'submitted' | 'not_submitted' | 'unavailable';
  lastActivityAt: string | null;
  version: number;
}

export type StatusUpdateResult<TPlan> =
  | { kind: 'not_found' }
  | { kind: 'version_conflict'; current: StatusCurrent }
  | { kind: 'ok'; current: StatusCurrent; plan: TPlan };

interface StatusRow {
  id: string;
  status: AssignmentStatus;
  submission_status: StatusCurrent['submissionStatus'];
  last_activity_at: Date | null;
  version: number;
}

const COLUMNS = 'id, status, submission_status, last_activity_at, version';

function toCurrent(row: StatusRow): StatusCurrent {
  return {
    id: row.id,
    status: row.status,
    submissionStatus: row.submission_status,
    lastActivityAt: row.last_activity_at?.toISOString() ?? null,
    version: row.version
  };
}

export function createStatusQueries(getPool: () => Pool) {
  return {
    async updateInTransaction<TPlan>(params: {
      studentId: string;
      assignmentId: string;
      status: AssignmentStatus;
      expectedVersion: number;
      recalculate: (tx: PlanningTx) => Promise<TPlan>;
    }): Promise<StatusUpdateResult<TPlan>> {
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query<StatusRow>(
          `SELECT ${COLUMNS} FROM assignments WHERE id = $1 AND student_id = $2 FOR UPDATE`,
          [params.assignmentId, params.studentId]
        );
        const existing = locked.rows[0];
        if (!existing) {
          await client.query('ROLLBACK');
          return { kind: 'not_found' };
        }
        if (existing.version !== params.expectedVersion) {
          await client.query('ROLLBACK');
          return { kind: 'version_conflict', current: toCurrent(existing) };
        }

        let saved = existing;
        if (existing.status !== params.status) {
          const updated = await client.query<StatusRow>(
            `UPDATE assignments
                SET status = $1::text,
                    last_activity_at = CASE WHEN $1::text IN ('already_started', 'finished')
                                            THEN now() ELSE last_activity_at END,
                    updated_at = now(),
                    version = version + 1
              WHERE id = $2 AND student_id = $3 AND version = $4
              RETURNING ${COLUMNS}`,
            [params.status, params.assignmentId, params.studentId, params.expectedVersion]
          );
          saved = updated.rows[0]!;
        }

        const plan = await params.recalculate(client as unknown as PlanningTx);
        await client.query('COMMIT');
        return { kind: 'ok', current: toCurrent(saved), plan };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  };
}
