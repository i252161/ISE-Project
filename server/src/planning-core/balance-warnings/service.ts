import { balanceWarningQueries } from '../../data-access/index';
import { computeStudentPlan } from '../start-by/service';
import { calculateBalanceWarnings, type BalanceWarning } from './rules';
import { getTodayInTimeZone } from '../start-by/r1b';

export function toKarachiDay(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return getTodayInTimeZone('Asia/Karachi', date);
}

export async function getBalanceWarnings(
  studentId: string,
  now: Date = new Date()
): Promise<BalanceWarning[]> {
  const today = getTodayInTimeZone('Asia/Karachi', now);
  const plan = await computeStudentPlan(studentId, { today });
  if (!plan) return [];

  const rows = await balanceWarningQueries.getStudentAssignments(studentId);
  const activityByAssignment = new Map(rows.map((row) => [
    row.assignmentId,
    {
      courseId: row.courseId,
      courseName: row.courseName,
      status: row.status,
      submissionStatus: row.submissionStatus,
      lastActivityAt: toKarachiDay(row.lastActivityAt)
    }
  ]));

  const planByAssignment = new Map(plan.assignments.map((item) => [item.assignmentId, item]));
  const assignments = rows.map((row) => {
    const planned = planByAssignment.get(row.assignmentId);
    return {
      id: row.assignmentId,
      courseId: row.courseId,
      courseName: row.courseName,
      status: row.status,
      submissionStatus: row.submissionStatus,
      startBy: planned?.startBy ?? null,
      lastActivityAt: activityByAssignment.get(row.assignmentId)?.lastActivityAt ?? null,
      notStartedConfirmed: false
    };
  });

  return calculateBalanceWarnings(today, assignments);
}
