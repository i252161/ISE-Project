export type BalanceWarningType =
  | 'possible_imbalance'
  | 'three_day_advisory'
  | 'urgent_start_by'
  | 'confirmed_not_started';

export interface BalanceWarning {
  type: BalanceWarningType;
  courseId: string;
  assignmentId: string | null;
  daysWithoutActivity: number;
  text: string;
}

export interface WarningAssignmentInput {
  id: string;
  courseId: string;
  courseName: string;
  status: 'not_started' | 'already_started' | 'finished';
  submissionStatus: 'submitted' | 'not_submitted' | 'unavailable';
  startBy: string | null;
  lastActivityAt: string | null;
  notStartedConfirmed: boolean;
}

function utcDay(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year!, month! - 1, day!) / 86400000;
}

export function calendarDayDistance(later: string, earlier: string): number {
  return Math.floor(utcDay(later) - utcDay(earlier));
}

export function activityWithinDays(
  lastActivityAt: string | null,
  today: string,
  days: number
): boolean {
  if (!lastActivityAt) return false;
  const activityDay = lastActivityAt.slice(0, 10);
  const distance = calendarDayDistance(today, activityDay);
  return distance >= 0 && distance <= days;
}

export function daysWithoutActivity(
  today: string,
  startBy: string,
  lastActivityAt: string | null
): number {
  const base = lastActivityAt && lastActivityAt.slice(0, 10) > startBy
    ? lastActivityAt.slice(0, 10)
    : startBy;
  return Math.max(0, calendarDayDistance(today, base));
}

export function calculateBalanceWarnings(
  today: string,
  assignments: WarningAssignmentInput[]
): BalanceWarning[] {
  const warnings: BalanceWarning[] = [];
  const courseIds = new Set(assignments.map((assignment) => assignment.courseId));

  for (const courseId of courseIds) {
    const courseAssignments = assignments.filter((assignment) => assignment.courseId === courseId);
    const courseName = courseAssignments[0]!.courseName;
    const relevant = courseAssignments
      .filter((assignment) =>
        assignment.status !== 'finished'
        && assignment.submissionStatus !== 'submitted'
        && assignment.startBy !== null
      )
      .sort((a, b) => a.startBy!.localeCompare(b.startBy!) || a.id.localeCompare(b.id));

    if (relevant.length === 0) continue;

    const triggering = relevant.find((assignment) => {
      const startBy = assignment.startBy!;
      return startBy <= today || calendarDayDistance(startBy, today) <= 3;
    });

    if (triggering) {
      const noCourseActivity = courseAssignments.every((assignment) =>
        !activityWithinDays(assignment.lastActivityAt, today, 7)
      );
      const otherCourseActivity = assignments.some((assignment) =>
        assignment.courseId !== courseId
        && activityWithinDays(assignment.lastActivityAt, today, 7)
      );

      if (noCourseActivity && otherCourseActivity) {
        const mostRecentCourseActivity = courseAssignments
          .map((assignment) => assignment.lastActivityAt?.slice(0, 10))
          .filter((date): date is string => date !== undefined)
          .sort((a, b) => b.localeCompare(a))[0];
        const possibleImbalanceDays = mostRecentCourseActivity
          ? calendarDayDistance(today, mostRecentCourseActivity)
          : triggering.startBy && triggering.startBy < today
            ? calendarDayDistance(today, triggering.startBy)
            : 0;
        warnings.push({
          type: 'possible_imbalance',
          courseId,
          assignmentId: null,
          daysWithoutActivity: possibleImbalanceDays,
          text: `No recent progress logged for ${courseName} - you may not have recorded it.`
        });
      }
    }

    for (const assignment of relevant) {
      if (!assignment.startBy || assignment.startBy > today) continue;

      const count = daysWithoutActivity(today, assignment.startBy, assignment.lastActivityAt);
      if (assignment.startBy < today && count >= 3) {
        warnings.push({
          type: 'three_day_advisory',
          courseId,
          assignmentId: assignment.id,
          daysWithoutActivity: count,
          text: `No activity logged for ${courseName} for ${count} days after the start-by date - progress may not have been recorded.`
        });
      }

      if (assignment.status !== 'already_started' && assignment.status !== 'finished') {
        if (!assignment.notStartedConfirmed) {
          warnings.push({
            type: 'urgent_start_by',
            courseId,
            assignmentId: assignment.id,
            daysWithoutActivity: count,
            text: `Urgent start-by warning for ${courseName}: the start-by date has been reached; progress is unknown.`
          });
        }
      }

      if (assignment.startBy < today && assignment.notStartedConfirmed) {
        warnings.push({
          type: 'confirmed_not_started',
          courseId,
          assignmentId: assignment.id,
          daysWithoutActivity: count,
          text: `Confirmed not started: ${courseName} has an assignment whose start-by date has passed.`
        });
      }
    }
  }

  return warnings;
}
