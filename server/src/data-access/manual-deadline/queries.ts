import type { Pool, PoolClient } from 'pg';
import type { PlanningTx } from '../start-by/queries';

export interface ManualDeadlineCurrent {
  id: string;
  officialDeadline: string | null;
  studentDeadline: string | null;
  version: number;
}

export type ManualDeadlineUpdateResult<TPlan> =
  | { kind: 'not_found' }
  | { kind: 'official_deadline_present'; current: ManualDeadlineCurrent }
  | { kind: 'version_conflict'; current: ManualDeadlineCurrent }
  | { kind: 'ok'; current: ManualDeadlineCurrent; plan: TPlan };

interface DeadlineRow {
  id: string;
  official_deadline: string | null;
  student_deadline: string | null;
  version: number;
}

function toCurrent(row: DeadlineRow): ManualDeadlineCurrent {
  return {
    id: row.id,
    officialDeadline: row.official_deadline,
    studentDeadline: row.student_deadline,
    version: row.version
  };
}

async function readCurrent(client: PoolClient, studentId: string, assignmentId: string): Promise<ManualDeadlineCurrent | null> {
  const result = await client.query<DeadlineRow>(
    `SELECT id, to_char(official_deadline, 'YYYY-MM-DD') AS official_deadline,
            to_char(student_deadline, 'YYYY-MM-DD') AS student_deadline, version
       FROM assignments
      WHERE id = $1 AND student_id = $2`,
    [assignmentId, studentId]
  );
  const row = result.rows[0];
  return row ? toCurrent(row) : null;
}

export function createManualDeadlineQueries(getPool: () => Pool) {
  return {
    async updateInTransaction<TPlan>(params: {
      studentId: string;
      assignmentId: string;
      deadline: string;
      expectedVersion: number;
      recalculate: (tx: PlanningTx) => Promise<TPlan>;
    }): Promise<ManualDeadlineUpdateResult<TPlan>> {
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        const update = await client.query<DeadlineRow>(
          `UPDATE assignments
              SET student_deadline = $1,
                  updated_at = now(),
                  version = version + 1
            WHERE id = $2 AND student_id = $3 AND version = $4
              AND official_deadline IS NULL
            RETURNING id, to_char(official_deadline, 'YYYY-MM-DD') AS official_deadline,
                      to_char(student_deadline, 'YYYY-MM-DD') AS student_deadline, version`,
          [params.deadline, params.assignmentId, params.studentId, params.expectedVersion]
        );
        const row = update.rows[0];

        if (!row) {
          const current = await readCurrent(client, params.studentId, params.assignmentId);
          await client.query('ROLLBACK');
          if (!current) return { kind: 'not_found' };
          if (current.version !== params.expectedVersion) return { kind: 'version_conflict', current };
          if (current.officialDeadline !== null) return { kind: 'official_deadline_present', current };
          return { kind: 'version_conflict', current };
        }

        const plan = await params.recalculate(client as unknown as PlanningTx);
        await client.query('COMMIT');
        return { kind: 'ok', current: toCurrent(row), plan };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  };
}
