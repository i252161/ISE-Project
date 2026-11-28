import type { Pool } from 'pg';

export interface SubtaskRecord {
  id: string;
  title: string;
  isCompleted: boolean;
  position: number;
  version: number;
  updatedAt: Date;
}

interface SubtaskRow {
  id: string;
  title: string;
  is_completed: boolean;
  position: number;
  version: number;
  updated_at: Date;
}

function toRecord(row: SubtaskRow): SubtaskRecord {
  return {
    id: row.id,
    title: row.title,
    isCompleted: row.is_completed,
    position: row.position,
    version: row.version,
    updatedAt: row.updated_at
  };
}

export function createSubtaskQueries(getPool: () => Pool) {
  return {
    async assignmentBelongsToStudent(studentId: string, assignmentId: string): Promise<boolean> {
      const result = await getPool().query<{ id: string }>(
        'SELECT id FROM assignments WHERE id = $1 AND student_id = $2',
        [assignmentId, studentId]
      );
      return result.rowCount === 1;
    },

    async listForAssignment(studentId: string, assignmentId: string): Promise<SubtaskRecord[] | null> {
      if (!(await this.assignmentBelongsToStudent(studentId, assignmentId))) {
        return null;
      }
      const result = await getPool().query<SubtaskRow>(
        `SELECT id, title, is_completed, position, version, updated_at
           FROM subtasks
          WHERE assignment_id = $1
          ORDER BY position ASC, id ASC`,
        [assignmentId]
      );
      return result.rows.map(toRecord);
    },

    async findForStudent(studentId: string, subtaskId: string): Promise<SubtaskRecord | null> {
      const result = await getPool().query<SubtaskRow>(
        `SELECT s.id, s.title, s.is_completed, s.position, s.version, s.updated_at
           FROM subtasks s
           JOIN assignments a ON a.id = s.assignment_id
          WHERE s.id = $1 AND a.student_id = $2`,
        [subtaskId, studentId]
      );
      const row = result.rows[0];
      return row ? toRecord(row) : null;
    },

    async create(studentId: string, assignmentId: string, title: string): Promise<SubtaskRecord | null> {
      if (!(await this.assignmentBelongsToStudent(studentId, assignmentId))) {
        return null;
      }
      const result = await getPool().query<SubtaskRow>(
        `INSERT INTO subtasks (assignment_id, title, is_completed, position, updated_at)
         VALUES (
           $1,
           $2,
           false,
           COALESCE((SELECT max(position) + 1 FROM subtasks WHERE assignment_id = $1), 1),
           now()
         )
         RETURNING id, title, is_completed, position, version, updated_at`,
        [assignmentId, title]
      );
      return toRecord(result.rows[0]!);
    },

    async patch(
      subtaskId: string,
      version: number,
      title: string,
      isCompleted: boolean,
      updatedAt: string
    ): Promise<'updated' | 'stale'> {
      const result = await getPool().query(
        `UPDATE subtasks
            SET title = $3,
                is_completed = $4,
                version = version + 1,
                updated_at = $5::timestamptz
          WHERE id = $1 AND version = $2`,
        [subtaskId, version, title, isCompleted, updatedAt]
      );
      return result.rowCount === 1 ? 'updated' : 'stale';
    },

    async remove(subtaskId: string, version: number): Promise<'deleted' | 'stale'> {
      const result = await getPool().query(
        'DELETE FROM subtasks WHERE id = $1 AND version = $2',
        [subtaskId, version]
      );
      return result.rowCount === 1 ? 'deleted' : 'stale';
    }
  };
}
