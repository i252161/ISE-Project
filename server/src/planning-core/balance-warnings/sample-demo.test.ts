import { afterAll, describe, expect, it } from 'vitest';
import { balanceWarningQueries, closePool, sessions } from '../../data-access/index.js';
import { computeStudentPlan } from '../start-by/service';
import { activityWithinDays } from './rules';
import { getBalanceWarnings, toKarachiDay } from './service';

describe('S-03 and S-09 against the globally seeded demo Student', () => {
  afterAll(async () => { await closePool(); });

  it('gives only Technical Writing a possible-imbalance notice', async () => {
    const today = process.env.SAMPLE_DATA_TODAY;
    if (!today) throw new Error('SAMPLE_DATA_TODAY was not set by the Vitest global setup.');
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const studentId = sessions.demoStudentId;

    const plan = await computeStudentPlan(studentId, { today });
    const proposal = plan?.assignments.find(
      (assignment) => assignment.course.name === 'Technical Writing' && assignment.title === 'Proposal Draft'
    );
    expect(proposal?.state).toBe('scheduled');
    expect(proposal?.startBy).toBe(today);

    const rows = await balanceWarningQueries.getStudentAssignments(studentId);
    const technicalWriting = rows.filter((row) => row.courseName === 'Technical Writing');
    expect(technicalWriting.length).toBeGreaterThan(0);
    expect(technicalWriting.every((row) =>
      !activityWithinDays(toKarachiDay(row.lastActivityAt), today!, 7)
    )).toBe(true);
    expect(rows.some((row) =>
      row.courseName !== 'Technical Writing'
      && activityWithinDays(toKarachiDay(row.lastActivityAt), today!, 7)
    )).toBe(true);

    const warnings = await getBalanceWarnings(studentId, new Date(`${today}T07:00:00.000Z`));
    const warningCourseIds = new Set(
      warnings.filter((warning) => warning.type === 'possible_imbalance').map((warning) => warning.courseId)
    );
    const courseNames = [...new Set(rows.map((row) => row.courseName))].sort();
    const resultByCourse = courseNames.map((courseName) => {
      const courseId = rows.find((row) => row.courseName === courseName)!.courseId;
      return { course: courseName, possibleImbalance: warningCourseIds.has(courseId) };
    });
    console.log('REAL S-03 TECHNICAL WRITING START-BY:', JSON.stringify({ state: proposal?.state, startBy: proposal?.startBy }));
    console.log('REAL S-09 POSSIBLE-IMBALANCE BY COURSE:', JSON.stringify(resultByCourse));
    expect(resultByCourse).toEqual([
      { course: 'Data Structures', possibleImbalance: false },
      { course: 'Database Systems', possibleImbalance: false },
      { course: 'Discrete Mathematics', possibleImbalance: false },
      { course: 'Programming Fundamentals', possibleImbalance: false },
      { course: 'Technical Writing', possibleImbalance: true }
    ]);
    const notice = warnings.find((warning) => warning.type === 'possible_imbalance')!;
    expect(notice.daysWithoutActivity).toBe(9);
    expect(notice.text).toContain('you may not have recorded it');
    expect(notice.text).not.toMatch(/no work was done/i);
  });
});
