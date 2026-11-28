import type { Pool } from 'pg';

export interface BalanceWarningAssignmentRow {
  assignmentId: string;
  courseId: string;
  courseName: string;
  status: 'not_started' | 'already_started' | 'finished';
  submissionStatus: 'submitted' | 'not_submitted' | 'unavailable';
  lastActivityAt: Date | null;
}

export function createBalanceWarningQueries(getPool: () => Pool) {
  return {
    async getStudentAssignments(studentId: string): Promise<BalanceWarningAssignmentRow[]> {
      const result = await getPool().query<{
        assignment_id: string;
        course_id: string;
        course_name: string;
        status: BalanceWarningAssignmentRow['status'];
        submission_status: BalanceWarningAssignmentRow['submissionStatus'];
        last_activity_at: Date | null;
      }>(
        `SELECT a.id AS assignment_id,
                c.id AS course_id,
                c.name AS course_name,
                a.status,
                a.submission_status,
                a.last_activity_at
           FROM assignments a
           JOIN courses c ON c.id = a.course_id
          WHERE a.student_id = $1
          ORDER BY c.name ASC, a.id ASC`,
        [studentId]
      );
      return result.rows.map((row) => ({
        assignmentId: row.assignment_id,
        courseId: row.course_id,
        courseName: row.course_name,
        status: row.status,
        submissionStatus: row.submission_status,
        lastActivityAt: row.last_activity_at
      }));
    }
  };
}
