import { describe, expect, it } from 'vitest';
import {
  activityWithinDays,
  calendarDayDistance,
  calculateBalanceWarnings,
  daysWithoutActivity,
  type WarningAssignmentInput
} from './rules';
import { toKarachiDay } from './service';

function assignment(overrides: Partial<WarningAssignmentInput> = {}): WarningAssignmentInput {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    courseId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    courseName: 'Math',
    status: 'not_started',
    submissionStatus: 'not_submitted',
    startBy: '2026-12-01',
    lastActivityAt: null,
    notStartedConfirmed: false,
    ...overrides
  };
}

describe('S-09 balance warning rules', () => {
  it('R3-A all three conditions true gives a possible imbalance notice', () => {
    const today = '2026-11-27';
    const rows = [
      assignment({ startBy: '2026-11-29', lastActivityAt: '2026-11-18T12:00:00Z' }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26T12:00:00Z'
      })
    ];
    const warnings = calculateBalanceWarnings(today, rows);
    expect(warnings.some((warning) => warning.type === 'possible_imbalance')).toBe(true);
  });

  it('R3-A fails when the upcoming assignment condition fails', () => {
    const today = '2026-11-27';
    const rows = [
      assignment({ startBy: '2026-12-10', lastActivityAt: null }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26T12:00:00Z'
      })
    ];
    expect(calculateBalanceWarnings(today, rows).some((warning) => warning.type === 'possible_imbalance')).toBe(false);
  });

  it('R3-A fails when the course has recent activity', () => {
    const today = '2026-11-27';
    const rows = [
      assignment({ startBy: '2026-11-29', lastActivityAt: '2026-11-26T12:00:00Z' }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26T12:00:00Z'
      })
    ];
    expect(calculateBalanceWarnings(today, rows).some((warning) => warning.type === 'possible_imbalance')).toBe(false);
  });

  it('R3-A fails when no other course has recent activity', () => {
    const today = '2026-11-27';
    const rows = [assignment({ startBy: '2026-11-29', lastActivityAt: null })];
    expect(calculateBalanceWarnings(today, rows).some((warning) => warning.type === 'possible_imbalance')).toBe(false);
  });

  it('worked example returns only Math', () => {
    const today = '2026-11-27';
    const rows = [
      assignment({ courseName: 'Math', startBy: '2026-11-29', lastActivityAt: '2026-11-18T12:00:00Z' }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: '2026-12-10',
        lastActivityAt: '2026-11-26T12:00:00Z'
      }),
      assignment({
        id: '33333333-3333-4333-8333-333333333333',
        courseId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        courseName: 'English',
        startBy: null,
        lastActivityAt: null
      })
    ];
    const notices = calculateBalanceWarnings(today, rows).filter((warning) => warning.type === 'possible_imbalance');
    expect(notices).toHaveLength(1);
    expect(notices[0]!.courseId).toBe(rows[0]!.courseId);
  });

  it('possible imbalance reports 9 days from the Math activity day', () => {
    const today = '2026-11-27';
    const warnings = calculateBalanceWarnings(today, [
      assignment({ courseName: 'Math', startBy: '2026-11-29', lastActivityAt: '2026-11-18' }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26'
      })
    ]);
    const notice = warnings.find((warning) => warning.type === 'possible_imbalance');
    expect(notice?.daysWithoutActivity).toBe(9);
  });

  it('possible imbalance uses days since triggering start-by when there was never activity', () => {
    const warnings = calculateBalanceWarnings('2026-11-27', [
      assignment({ courseName: 'Math', startBy: '2026-11-24', lastActivityAt: null }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26'
      })
    ]);
    expect(warnings.find((warning) => warning.type === 'possible_imbalance')?.daysWithoutActivity).toBe(3);
  });

  it('advisory BVA Wednesday 2 no, Thursday 3 yes, Friday 4 yes', () => {
    expect(daysWithoutActivity('2026-11-25', '2026-11-23', null)).toBe(2);
    expect(daysWithoutActivity('2026-11-26', '2026-11-23', null)).toBe(3);
    expect(daysWithoutActivity('2026-11-27', '2026-11-23', null)).toBe(4);
    expect(calculateBalanceWarnings('2026-11-25', [assignment({ startBy: '2026-11-23' })])
      .some((warning) => warning.type === 'three_day_advisory')).toBe(false);
    expect(calculateBalanceWarnings('2026-11-26', [assignment({ startBy: '2026-11-23' })])
      .some((warning) => warning.type === 'three_day_advisory')).toBe(true);
  });

  it('exactly 7 and exactly 3 boundaries are applied', () => {
    expect(activityWithinDays('2026-11-20T12:00:00Z', '2026-11-27', 7)).toBe(true);
    expect(activityWithinDays('2026-11-19T12:00:00Z', '2026-11-27', 7)).toBe(false);
    expect(calendarDayDistance('2026-11-26', '2026-11-23')).toBe(3);
  });

  it('activity restarts the count and timer sessions do not', () => {
    expect(daysWithoutActivity('2026-11-27', '2026-11-20', '2026-11-26T12:00:00Z')).toBe(1);
    expect(daysWithoutActivity('2026-11-27', '2026-11-20', null)).toBe(7);
  });

  it('separate balance and urgent warnings use different types', () => {
    const warnings = calculateBalanceWarnings('2026-11-27', [
      assignment({ startBy: '2026-11-25', lastActivityAt: null }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26T12:00:00Z'
      })
    ]);
    expect(warnings.some((warning) => warning.type === 'possible_imbalance')).toBe(true);
    expect(warnings.some((warning) => warning.type === 'urgent_start_by')).toBe(true);
  });

  it('confirmed Not Started requires the fixture flag and unknown progress does not confirm it', () => {
    const confirmed = calculateBalanceWarnings('2026-11-27', [
      assignment({ startBy: '2026-11-25', notStartedConfirmed: true })
    ]);
    expect(confirmed.some((warning) => warning.type === 'confirmed_not_started')).toBe(true);

    const unknown = calculateBalanceWarnings('2026-11-27', [
      assignment({ startBy: '2026-11-25', notStartedConfirmed: false })
    ]);
    expect(unknown.some((warning) => warning.type === 'confirmed_not_started')).toBe(false);
  });

  it('confirmed Not Started suppresses urgent start-by for the same assignment', () => {
    const warnings = calculateBalanceWarnings('2026-11-27', [
      assignment({ startBy: '2026-11-25', notStartedConfirmed: true })
    ]);
    expect(warnings.some((warning) => warning.type === 'confirmed_not_started')).toBe(true);
    expect(warnings.some((warning) => warning.type === 'urgent_start_by')).toBe(false);
  });

  it('today is an urgent start-by boundary and wording is cautious', () => {
    const warnings = calculateBalanceWarnings('2026-11-27', [
      assignment({ startBy: '2026-11-27' })
    ]);
    expect(warnings.some((warning) => warning.type === 'urgent_start_by')).toBe(true);
    for (const warning of warnings) {
      expect(warning.text.toLowerCase()).not.toContain('no work was done');
    }
  });

  it('Asia/Karachi calendar day subtraction ignores time of day', () => {
    expect(calendarDayDistance('2026-11-27', '2026-11-24')).toBe(3);
  });

  it('converts a UTC timestamp to the Karachi calendar day', () => {
    expect(toKarachiDay(new Date('2026-11-28T20:00:00Z'))).toBe('2026-11-29');
  });

  it('Karachi day conversion changes the 7-day activity boundary', () => {
    expect(activityWithinDays('2026-11-21', '2026-11-28', 7)).toBe(true);
    expect(activityWithinDays('2026-11-20', '2026-11-28', 7)).toBe(false);
  });

  it('recent activity on an undated assignment still counts for its course and other-course activity', () => {
    const today = '2026-11-27';
    const warnings = calculateBalanceWarnings(today, [
      assignment({ courseName: 'Math', startBy: '2026-11-29', lastActivityAt: null }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26'
      })
    ]);
    expect(warnings.some((warning) => warning.type === 'possible_imbalance')).toBe(true);

    const warningsForOtherCourse = calculateBalanceWarnings(today, [
      assignment({ courseName: 'Math', startBy: '2026-11-29', lastActivityAt: null }),
      assignment({
        id: '22222222-2222-4222-8222-222222222222',
        courseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        courseName: 'Physics',
        startBy: null,
        lastActivityAt: '2026-11-26'
      })
    ]);
    expect(warningsForOtherCourse.some((warning) => warning.type === 'possible_imbalance')).toBe(true);
  });

  it('three-day text is clear and never claims no work was done', () => {
    const warning = calculateBalanceWarnings('2026-11-26', [
      assignment({ courseName: 'Math', startBy: '2026-11-23' })
    ]).find((item) => item.type === 'three_day_advisory');
    expect(warning?.text).toContain('No activity logged');
    expect(warning?.text).toContain('progress may not have been recorded');
    expect(warning?.text.toLowerCase()).not.toContain('no work was done');
  });
});
