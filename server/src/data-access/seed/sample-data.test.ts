import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, runMigrations, sessions } from '../index';
import { seedSampleData } from './load-sample-data';
import { addDays, buildSampleData } from './sample-data';

const TODAY = '2026-12-07';
const NOW = new Date('2026-12-07T07:00:00Z'); // 12:00 Karachi
const data = buildSampleData('00000000-0000-4000-8000-0000000000aa', TODAY);
const pool = () => getPool();

async function newStudent(): Promise<string> {
  const r = await pool().query<{ id: string }>(
    "INSERT INTO students (display_name, time_zone, is_sample) VALUES ($1, 'Asia/Karachi', true) RETURNING id",
    [`E-04 test ${randomUUID()}`]
  );
  return r.rows[0]!.id;
}

describe('E-04 sample data: deterministic dataset', () => {
  it('has at least 50 assignments across exactly 5 courses, every course used', () => {
    expect(data.assignments.length).toBeGreaterThanOrEqual(50);
    expect(data.courses).toHaveLength(5);
    for (const c of data.courses) expect(data.assignments.some((a) => a.courseId === c.id)).toBe(true);
  });

  it('has undated assignments and sample Student deadlines', () => {
    expect(data.assignments.filter((a) => a.officialDeadline === null && a.studentDeadline === null).length).toBeGreaterThanOrEqual(3);
    expect(data.assignments.some((a) => a.officialDeadline === null && a.studentDeadline !== null)).toBe(true);
    expect(data.assignments.some((a) => a.officialDeadline !== null && a.studentDeadline !== null)).toBe(true);
    expect(data.assignments.filter((a) => a.studentDeadline !== null).every((a) => a.studentDeadline! >= TODAY)).toBe(true);
  });

  it('has every assignment and submission status', () => {
    expect([...new Set(data.assignments.map((a) => a.status))].sort()).toEqual(['already_started', 'finished', 'not_started']);
    expect([...new Set(data.assignments.map((a) => a.submissionStatus))].sort()).toEqual(['not_submitted', 'submitted', 'unavailable']);
    expect(data.assignments.some((a) => a.status === 'finished' && a.submissionStatus === 'not_submitted')).toBe(true);
    expect(data.assignments.some((a) => a.status !== 'finished' && a.submissionStatus === 'submitted')).toBe(true);
  });

  it('has past, today, shared, and future deadlines', () => {
    const deadlines = data.assignments.map((a) => a.officialDeadline).filter((d): d is string => d !== null);
    expect(deadlines.some((d) => d < TODAY)).toBe(true);
    expect(deadlines.filter((d) => d === TODAY)).toHaveLength(1);
    expect(deadlines.some((d) => d >= addDays(TODAY, 14))).toBe(true);
    expect(deadlines.filter((d) => d === addDays(TODAY, 4))).toHaveLength(2);
  });

  it('makes search testable: "Lab 3" appears in more than one course', () => {
    const labs = data.assignments.filter((a) => a.title === 'Lab 3');
    expect(new Set(labs.map((a) => a.courseId)).size).toBeGreaterThanOrEqual(2);
  });

  it('has ratings with one unrated course, partial availability including zero, effort and reports', () => {
    expect(data.ratings).toHaveLength(4);
    expect(data.availability).toHaveLength(10); // 14 days minus the four blank days
    expect(data.availability.some((d) => d.studyDate === TODAY)).toBe(true);
    expect(data.availability.some((d) => d.studyDate === addDays(TODAY, 13))).toBe(true);
    expect(data.availability.some((d) => d.hours === 0)).toBe(true);
    expect(data.assignments.some((a) => a.effortHours !== null)).toBe(true);
    expect(data.assignments.some((a) => a.effortHours === null)).toBe(true);
    expect(data.reports.some((r) => r.remainingHours === 0)).toBe(true);
    expect(data.subtasks.length).toBeGreaterThan(0);
    expect(data.timerSessions.some((session) => session.durationSeconds === 0)).toBe(true);
    expect(data.timerSessions.some((session) => session.pausedSeconds > 0)).toBe(true);
    expect(data.overrides.length).toBeGreaterThan(0);
  });

  it('has one course with its last activity exactly 9 days ago', () => {
    const lastActivityByCourse = data.courses.map((course) => {
      const activityDays = data.assignments
        .filter((assignment) => assignment.courseId === course.id && assignment.lastActivityAt !== null)
        .map((assignment) => assignment.lastActivityAt!.slice(0, 10))
        .sort();
      return { course: course.name, last: activityDays.at(-1) };
    });
    expect(lastActivityByCourse.filter((item) => item.last === addDays(TODAY, -9))).toEqual([
      { course: 'Technical Writing', last: addDays(TODAY, -9) }
    ]);
    expect(lastActivityByCourse.filter((item) => item.course !== 'Technical Writing').every((item) => item.last! >= addDays(TODAY, -7))).toBe(true);
  });

  it('keeps every seeded value within the data-model limits', () => {
    const halfStep = (value: number) => value * 2 === Math.trunc(value * 2);
    for (const assignment of data.assignments) {
      if (assignment.effortHours !== null) {
        expect(assignment.effortHours).toBeGreaterThanOrEqual(0.5);
        expect(assignment.effortHours).toBeLessThanOrEqual(200);
        expect(halfStep(assignment.effortHours)).toBe(true);
      }
      expect((assignment.effortHours === null) === (assignment.effortUpdatedAt === null)).toBe(true);
    }
    for (const day of data.availability) {
      expect(day.hours).toBeGreaterThanOrEqual(0);
      expect(day.hours).toBeLessThanOrEqual(24);
      expect(halfStep(day.hours)).toBe(true);
    }
    for (const report of data.reports) {
      expect(report.remainingHours).toBeGreaterThanOrEqual(0);
      expect(report.remainingHours).toBeLessThanOrEqual(200);
      expect(halfStep(report.remainingHours)).toBe(true);
    }
    for (const rating of data.ratings) {
      expect(Number.isInteger(rating.rating)).toBe(true);
      expect(rating.rating).toBeGreaterThanOrEqual(1);
      expect(rating.rating).toBeLessThanOrEqual(5);
    }
    for (const override of data.overrides) {
      expect(override.hours).toBeGreaterThan(0);
      expect(halfStep(override.hours)).toBe(true);
    }
    for (const subtask of data.subtasks) expect(subtask.title).toBe(subtask.title.trim());
  });

  it('is deterministic and uses unique ids', () => {
    expect(buildSampleData(data.studentId, TODAY)).toEqual(data);
    const ids = [
      ...data.courses, ...data.ratings, ...data.assignments, ...data.availability, ...data.reports,
      ...data.subtasks, ...data.timerSessions, ...data.overrides
    ].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(buildSampleData('00000000-0000-4000-8000-0000000000bb', TODAY).assignments[0]!.id).not.toBe(data.assignments[0]!.id);
  });
});

describe('E-04 sample data: PostgreSQL reload safety', () => {
  beforeAll(async () => { await runMigrations(pool()); });
  afterAll(async () => { await closePool(); });

  it('shows the database foreign key constraints used for the reset safety review', async () => {
    const result = await pool().query(
      'SELECT conrelid::regclass, confrelid::regclass, pg_get_constraintdef(oid) FROM pg_constraint WHERE contype=\'f\';'
    );
    console.log('FOREIGN KEY QUERY RESULT:', JSON.stringify(result.rows));
    expect(result.rows.length).toBeGreaterThan(0);
  });

  it('sample counts stay identical after two runs', async () => {
    const studentId = await newStudent();
    const first = await seedSampleData(pool(), { studentId, now: NOW });
    const firstCounts = await countsFor(studentId, first.today);
    console.log('SEED RUN 1 TABLE COUNTS:', JSON.stringify(firstCounts));
    const second = await seedSampleData(pool(), { studentId, now: NOW });
    const secondCounts = await countsFor(studentId, second.today);
    console.log('SEED RUN 2 TABLE COUNTS:', JSON.stringify(secondCounts));
    expect(second.counts).toEqual(first.counts);
    expect(secondCounts).toEqual(firstCounts);
    expect(firstCounts.courses).toBe(5);
    expect(firstCounts.assignments).toBeGreaterThanOrEqual(50);
    expect(firstCounts.subtasks).toBeGreaterThan(0);
    expect(firstCounts.overrides).toBeGreaterThan(0);
    expect(firstCounts.timer_sessions).toBeGreaterThan(0);
    expect(firstCounts.baselines).toBe(0);
    expect(firstCounts.student_deadlines).toBeGreaterThan(0);
    const duplicates = await pool().query(
      `SELECT table_name, duplicate_key, row_count FROM (
         SELECT 'courses'::text AS table_name, name AS duplicate_key, count(*)::int AS row_count
           FROM courses WHERE student_id = $1 AND is_sample = true GROUP BY name HAVING count(*) > 1
         UNION ALL
         SELECT 'assignments', course_id::text || ':' || title, count(*)::int
           FROM assignments WHERE student_id = $1 AND is_sample = true GROUP BY course_id, title HAVING count(*) > 1
         UNION ALL
         SELECT 'ratings', course_id::text, count(*)::int
           FROM course_skill_ratings r JOIN courses c ON c.id = r.course_id
          WHERE c.student_id = $1 AND c.is_sample = true GROUP BY course_id HAVING count(*) > 1
         UNION ALL
         SELECT 'availability', study_date::text, count(*)::int
           FROM study_availability WHERE student_id = $1 AND study_date BETWEEN $2::date AND ($2::date + 13)
          GROUP BY study_date HAVING count(*) > 1
         UNION ALL
         SELECT 'reports', assignment_id::text || ':' || reported_at::text || ':' || remaining_hours::text, count(*)::int
           FROM remaining_hours_reports r JOIN assignments a ON a.id = r.assignment_id
          WHERE a.student_id = $1 AND a.is_sample = true
          GROUP BY assignment_id, reported_at, remaining_hours HAVING count(*) > 1
       ) duplicates`,
      [studentId, first.today]
    );
    console.log('DUPLICATE-CHECK SQL RESULT:', JSON.stringify(duplicates.rows));
    expect(duplicates.rows).toEqual([]);
  });

  it('preserves a non-sample course, rating, effort and report through two seed runs', async () => {
    const studentId = await newStudent();
    const courseId = randomUUID();
    const assignmentId = randomUUID();
    await pool().query("INSERT INTO courses (id, student_id, name, is_sample) VALUES ($1, $2, 'My own course', false)", [courseId, studentId]);
    await pool().query('INSERT INTO course_skill_ratings (student_id, course_id, rating) VALUES ($1, $2, 4)', [studentId, courseId]);
    await pool().query(
      `INSERT INTO assignments (id, student_id, course_id, title, is_sample, effort_hours, effort_updated_at)
       VALUES ($1, $2, $3, 'My own assignment', false, 6.5, $4)`,
      [assignmentId, studentId, courseId, NOW]
    );
    await pool().query(
      'INSERT INTO remaining_hours_reports (assignment_id, remaining_hours, reported_at) VALUES ($1, 3, $2)',
      [assignmentId, NOW]
    );

    await seedSampleData(pool(), { studentId, now: NOW });
    await seedSampleData(pool(), { studentId, now: NOW });

    const preserved = await pool().query(
      `SELECT c.is_sample AS course_sample, r.rating, a.is_sample AS assignment_sample,
              a.effort_hours::text AS effort_hours, h.remaining_hours::text AS remaining_hours
         FROM courses c
         JOIN course_skill_ratings r ON r.course_id = c.id AND r.student_id = c.student_id
         JOIN assignments a ON a.course_id = c.id AND a.student_id = c.student_id
         JOIN remaining_hours_reports h ON h.assignment_id = a.id
        WHERE c.id = $1 AND a.id = $2 AND c.student_id = $3`,
      [courseId, assignmentId, studentId]
    );
    expect(preserved.rows).toEqual([{
      course_sample: false, rating: 4, assignment_sample: false, effort_hours: '6.5', remaining_hours: '3.0'
    }]);
  });

  it('preserves availability on seeded and out-of-range days without duplicating it', async () => {
    const studentId = await newStudent();
    const availabilityId = randomUUID();
    const outsideAvailabilityId = randomUUID();
    await pool().query(
      "INSERT INTO study_availability (id, student_id, study_date, hours, source) VALUES ($1, $2, $3, 9, 'individual')",
      [availabilityId, studentId, TODAY]
    );
    await pool().query(
      "INSERT INTO study_availability (id, student_id, study_date, hours, source) VALUES ($1, $2, $3, 6, 'individual')",
      [outsideAvailabilityId, studentId, addDays(TODAY, 14)]
    );
    await seedSampleData(pool(), { studentId, now: NOW });
    await seedSampleData(pool(), { studentId, now: NOW });
    const rows = await pool().query(
      'SELECT id, hours::text, source FROM study_availability WHERE student_id = $1 AND study_date IN ($2, $3) ORDER BY study_date',
      [studentId, TODAY, addDays(TODAY, 14)]
    );
    expect(rows.rows).toEqual([
      { id: availabilityId, hours: '9.0', source: 'individual' },
      { id: outsideAvailabilityId, hours: '6.0', source: 'individual' }
    ]);
  });

  it('cascades only sample assignment children; non-sample assignment children survive', async () => {
    const studentId = await newStudent();
    await seedSampleData(pool(), { studentId, now: NOW });
    const sampleAssignment = await pool().query<{ id: string }>(
      "SELECT id FROM assignments WHERE student_id = $1 AND is_sample = true AND title = 'Pseudocode Worksheet'", [studentId]
    );
    const ownCourse = randomUUID();
    const ownAssignment = randomUUID();
    await pool().query("INSERT INTO courses (id, student_id, name, is_sample) VALUES ($1, $2, 'Own course', false)", [ownCourse, studentId]);
    await pool().query("INSERT INTO assignments (id, student_id, course_id, title, is_sample) VALUES ($1, $2, $3, 'Own assignment', false)", [ownAssignment, studentId, ownCourse]);
    for (const assignmentId of [sampleAssignment.rows[0]!.id, ownAssignment]) {
      await pool().query("INSERT INTO subtasks (assignment_id, title, position) VALUES ($1, 'Child', 1)", [assignmentId]);
      await pool().query(
        `INSERT INTO study_timer_sessions (student_id, assignment_id, state, started_at, ended_at, duration_seconds)
         VALUES ($1, $2, 'stopped', $3, $3, 0)`, [studentId, assignmentId, NOW]
      );
      await pool().query('INSERT INTO allocation_overrides (assignment_id, study_date, hours) VALUES ($1, $2, 1)', [assignmentId, TODAY]);
    }

    await seedSampleData(pool(), { studentId, now: NOW });

    const children = await pool().query(
      `SELECT (SELECT count(*)::int FROM subtasks s JOIN assignments a ON a.id = s.assignment_id WHERE a.id = $1) AS sample_subtasks,
              (SELECT count(*)::int FROM study_timer_sessions t WHERE t.assignment_id = $1) AS sample_timers,
              (SELECT count(*)::int FROM allocation_overrides o JOIN assignments a ON a.id = o.assignment_id WHERE a.id = $1) AS sample_overrides,
              (SELECT count(*)::int FROM subtasks WHERE assignment_id = $2) AS own_subtasks,
              (SELECT count(*)::int FROM study_timer_sessions WHERE assignment_id = $2) AS own_timers,
              (SELECT count(*)::int FROM allocation_overrides WHERE assignment_id = $2) AS own_overrides`,
      [sampleAssignment.rows[0]!.id, ownAssignment]
    );
    expect(children.rows[0]).toEqual({ sample_subtasks: 0, sample_timers: 0, sample_overrides: 0, own_subtasks: 1, own_timers: 1, own_overrides: 1 });
  });

  it('fails and rolls back when a non-sample assignment depends on a sample course', async () => {
    const studentId = await newStudent();
    await seedSampleData(pool(), { studentId, now: NOW });
    const sampleCourse = await pool().query<{ id: string }>(
      'SELECT id FROM courses WHERE student_id = $1 AND is_sample = true LIMIT 1', [studentId]
    );
    const nonSampleAssignment = randomUUID();
    await pool().query(
      `INSERT INTO assignments (id, student_id, course_id, title, is_sample, effort_hours, effort_updated_at)
       VALUES ($1, $2, $3, 'Non-sample child of sample course', false, 4, $4)`,
      [nonSampleAssignment, studentId, sampleCourse.rows[0]!.id, NOW]
    );
    await pool().query(
      'INSERT INTO remaining_hours_reports (assignment_id, remaining_hours, reported_at) VALUES ($1, 2, $2)',
      [nonSampleAssignment, NOW]
    );
    const before = await countsFor(studentId, TODAY);

    await expect(seedSampleData(pool(), { studentId, now: NOW })).rejects.toThrow(/non-sample assignment .* depends on a sample course/);

    expect(await countsFor(studentId, TODAY)).toEqual(before);
    const preserved = await pool().query(
      `SELECT a.is_sample, a.effort_hours::text AS effort_hours, r.remaining_hours::text AS remaining_hours
         FROM assignments a JOIN remaining_hours_reports r ON r.assignment_id = a.id
        WHERE a.id = $1 AND a.student_id = $2`,
      [nonSampleAssignment, studentId]
    );
    expect(preserved.rows).toEqual([{ is_sample: false, effort_hours: '4.0', remaining_hours: '2.0' }]);
  });

  it('keeps a Student session valid across sample reloads', async () => {
    const studentId = await newStudent();
    const { sessionId } = await sessions.issue(studentId);
    await seedSampleData(pool(), { studentId, now: NOW });
    await seedSampleData(pool(), { studentId, now: NOW });
    expect((await sessions.validate(sessionId))?.studentId).toBe(studentId);
  });

  it('reloads the sample dataset on the next day without duplicate rows', async () => {
    const studentId = await newStudent();
    const first = await seedSampleData(pool(), { studentId, now: NOW });
    const next = await seedSampleData(pool(), { studentId, now: new Date(NOW.getTime() + 24 * 60 * 60 * 1000) });

    expect(next.today).toBe(addDays(first.today, 1));
    const counts = await countsFor(studentId, next.today);
    expect(counts.assignments).toBe(next.counts.assignments);
    expect(counts.availability).toBe(14);
    expect(counts.subtasks).toBe(next.counts.subtasks);
  });

  it('serializes concurrent reloads without duplicating sample rows', async () => {
    const studentId = await newStudent();
    const results = await Promise.all([
      seedSampleData(pool(), { studentId, now: NOW }),
      seedSampleData(pool(), { studentId, now: NOW }),
      seedSampleData(pool(), { studentId, now: NOW })
    ]);

    expect(results.map((result) => result.counts)).toEqual([results[0]!.counts, results[0]!.counts, results[0]!.counts]);
    const counts = await countsFor(studentId, TODAY);
    expect(counts.courses).toBe(results[0]!.counts.courses);
    expect(counts.assignments).toBe(results[0]!.counts.assignments);
    expect(counts.subtasks).toBe(results[0]!.counts.subtasks);
    expect(counts.timer_sessions).toBe(results[0]!.counts.timerSessions);
    expect(counts.overrides).toBe(results[0]!.counts.overrides);
  });

  it('does not create an unknown Student', async () => {
    await expect(seedSampleData(pool(), { studentId: randomUUID(), now: NOW })).rejects.toThrow(/does not exist/);
  });
});

async function countsFor(studentId: string, today: string) {
  const { rows } = await pool().query(
    `SELECT
       (SELECT count(*)::int FROM courses WHERE student_id = $1 AND is_sample = true) AS courses,
       (SELECT count(*)::int FROM course_skill_ratings r JOIN courses c ON c.id = r.course_id WHERE c.student_id = $1 AND c.is_sample = true) AS ratings,
       (SELECT count(*)::int FROM assignments WHERE student_id = $1 AND is_sample = true) AS assignments,
       (SELECT count(*)::int FROM study_availability WHERE student_id = $1 AND study_date BETWEEN $2::date AND ($2::date + 13)) AS availability,
       (SELECT count(*)::int FROM remaining_hours_reports r JOIN assignments a ON a.id = r.assignment_id WHERE a.student_id = $1 AND a.is_sample = true) AS reports,
       (SELECT count(*)::int FROM subtasks s JOIN assignments a ON a.id = s.assignment_id WHERE a.student_id = $1 AND a.is_sample = true) AS subtasks,
       (SELECT count(*)::int FROM allocation_overrides o JOIN assignments a ON a.id = o.assignment_id WHERE a.student_id = $1 AND a.is_sample = true) AS overrides,
       (SELECT count(*)::int FROM study_timer_sessions t JOIN assignments a ON a.id = t.assignment_id WHERE a.student_id = $1 AND a.is_sample = true) AS timer_sessions,
       (SELECT count(*)::int FROM weekly_availability_baselines WHERE student_id = $1) AS baselines,
       (SELECT count(*)::int FROM assignments WHERE student_id = $1 AND is_sample = true AND student_deadline IS NOT NULL) AS student_deadlines`,
    [studentId, today]
  );
  return rows[0];
}
