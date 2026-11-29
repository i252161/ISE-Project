import { getPool } from '../index';
import type { PlanningTx } from '../start-by/queries';

export interface AllocationOverrideRecord {
  assignmentId: string;
  date: string;
  hours: number;
  version: number;
}

export type SaveAllocationOverrideResult =
  | { kind: 'not_found' }
  | { kind: 'version_conflict'; current: AllocationOverrideRecord }
  | { kind: 'over_capacity'; availableHours: number }
  | { kind: 'ok'; override: AllocationOverrideRecord; plan: unknown };

export const allocationQueries = {
  async getAssignmentOverrides(studentId: string, assignmentId: string) {
    const pool = getPool();
    const owned = await pool.query<{ id: string }>(
      'SELECT id FROM assignments WHERE id = $1 AND student_id = $2', [assignmentId, studentId]
    );
    if (!owned.rows[0]) return null;
    const result = await pool.query<{ assignment_id: string; study_date: string; hours: string; version: number }>(
      `SELECT o.assignment_id, to_char(o.study_date, 'YYYY-MM-DD') AS study_date, o.hours, o.version
       FROM allocation_overrides o JOIN assignments a ON a.id = o.assignment_id
       WHERE a.student_id = $1 AND o.assignment_id = $2 ORDER BY o.study_date`, [studentId, assignmentId]
    );
    return result.rows.map((row) => ({ assignmentId: row.assignment_id, date: row.study_date, hours: Number(row.hours), version: row.version }));
  },

  async saveOverrideInTx<TPlan>(params: {
    studentId: string;
    assignmentId: string;
    date: string;
    hours: number;
    expectedVersion: number | null;
    recalculate: (tx: PlanningTx) => Promise<TPlan>;
  }): Promise<SaveAllocationOverrideResult> {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const assignment = await client.query<{ id: string }>(
        'SELECT id FROM assignments WHERE id = $1 AND student_id = $2', [params.assignmentId, params.studentId]
      );
      if (!assignment.rows[0]) {
        await client.query('ROLLBACK');
        return { kind: 'not_found' };
      }

      // Serialize a student's allocation edits so competing edits cannot spend the same hours.
      await client.query('SELECT id FROM students WHERE id = $1 FOR UPDATE', [params.studentId]);
      const existing = await client.query<{ assignment_id: string; study_date: string; hours: string; version: number }>(
        `SELECT assignment_id, to_char(study_date, 'YYYY-MM-DD') AS study_date, hours, version
         FROM allocation_overrides WHERE assignment_id = $1 AND study_date = $2 FOR UPDATE`,
        [params.assignmentId, params.date]
      );
      const current = existing.rows[0];
      if (current && current.version !== params.expectedVersion) {
        await client.query('ROLLBACK');
        return { kind: 'version_conflict', current: { assignmentId: current.assignment_id, date: current.study_date, hours: Number(current.hours), version: current.version } };
      }
      if (!current && params.expectedVersion !== null) {
        await client.query('ROLLBACK');
        return { kind: 'version_conflict', current: { assignmentId: params.assignmentId, date: params.date, hours: 0, version: 0 } };
      }

      const capacity = await client.query<{ available: string | null; other_hours: string | null }>(
        `SELECT v.hours AS available, sum(o.hours) AS other_hours
         FROM (SELECT hours FROM study_availability WHERE student_id = $1 AND study_date = $2) v
         LEFT JOIN allocation_overrides o ON o.study_date = $2
           AND o.assignment_id <> $3
           AND EXISTS (SELECT 1 FROM assignments a WHERE a.id = o.assignment_id AND a.student_id = $1)
         GROUP BY v.hours`, [params.studentId, params.date, params.assignmentId]
      );
      const row = capacity.rows[0];
      const availableHours = row?.available === null || row?.available === undefined
        ? 0
        : Math.max(0, Number(row.available) - Number(row.other_hours ?? 0));
      if (params.hours > availableHours) {
        await client.query('ROLLBACK');
        return { kind: 'over_capacity', availableHours };
      }

      const saved = current
        ? await client.query<{ assignment_id: string; study_date: string; hours: string; version: number }>(
            `UPDATE allocation_overrides SET hours = $1, version = version + 1, updated_at = now()
             WHERE assignment_id = $2 AND study_date = $3 AND version = $4
             RETURNING assignment_id, to_char(study_date, 'YYYY-MM-DD') AS study_date, hours, version`,
            [params.hours, params.assignmentId, params.date, params.expectedVersion]
          )
        : await client.query<{ assignment_id: string; study_date: string; hours: string; version: number }>(
            `INSERT INTO allocation_overrides (assignment_id, study_date, hours)
             VALUES ($1, $2, $3) RETURNING assignment_id, to_char(study_date, 'YYYY-MM-DD') AS study_date, hours, version`,
            [params.assignmentId, params.date, params.hours]
          );
      if (!saved.rows[0]) {
        await client.query('ROLLBACK');
        const latest = await getPool().query<{ assignment_id: string; study_date: string; hours: string; version: number }>(
          `SELECT assignment_id, to_char(study_date, 'YYYY-MM-DD') AS study_date, hours, version FROM allocation_overrides WHERE assignment_id = $1 AND study_date = $2`,
          [params.assignmentId, params.date]
        );
        const value = latest.rows[0];
        return value
          ? { kind: 'version_conflict', current: { assignmentId: value.assignment_id, date: value.study_date, hours: Number(value.hours), version: value.version } }
          : { kind: 'not_found' };
      }
      const plan = await params.recalculate(client as unknown as PlanningTx);
      await client.query('COMMIT');
      const value = saved.rows[0];
      return {
        kind: 'ok',
        override: { assignmentId: value.assignment_id, date: value.study_date, hours: Number(value.hours), version: value.version },
        plan
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
};
