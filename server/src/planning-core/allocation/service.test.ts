import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, runMigrations } from '../../data-access/index';
import { recalculateStudentPlan } from '../recalculate';
import { getAssignmentAllocation, saveAssignmentAllocation, validateAllocationBody } from './service';

describe('S-04 allocation overrides', () => {
  const studentId = randomUUID();
  const courseId = randomUUID();
  const assignmentA = randomUUID();
  const assignmentB = randomUUID();
  const otherStudentId = randomUUID();
  const otherCourseId = randomUUID();
  const otherAssignmentId = randomUUID();
  const todayParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const today = `${todayParts.find((part) => part.type === 'year')!.value}-${todayParts.find((part) => part.type === 'month')!.value}-${todayParts.find((part) => part.type === 'day')!.value}`;
  const addDays = (date: string, days: number) => {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
  };
  const monday = today;
  const tuesday = addDays(today, 1);
  const wednesday = addDays(today, 2);
  const thursday = addDays(today, 3);
  const friday = addDays(today, 4);

  beforeAll(async () => {
    const pool = getPool();
    await runMigrations(pool, path.resolve(__dirname, '../../data-access/migrations'));
    await pool.query(`INSERT INTO students (id, display_name, time_zone, is_sample) VALUES ($1, 'S-04 Student', 'Asia/Karachi', false), ($2, 'Other S-04 Student', 'Asia/Karachi', false)`, [studentId, otherStudentId]);
    await pool.query(`INSERT INTO courses (id, student_id, name, is_sample) VALUES ($1, $2, 'S-04 Course', false), ($3, $4, 'Other S-04 Course', false)`, [courseId, studentId, otherCourseId, otherStudentId]);
    await pool.query(
      `INSERT INTO assignments (id, student_id, course_id, title, official_deadline, effort_hours, effort_updated_at, is_sample)
       VALUES ($1, $2, $3, 'A', $4, 6, now(), false), ($5, $2, $3, 'B', $6, 4, now(), false), ($7, $8, $9, 'Other Student assignment', $6, 4, now(), false)`,
      [assignmentA, studentId, courseId, thursday, assignmentB, friday, otherAssignmentId, otherStudentId, otherCourseId]
    );
    await pool.query(
      `INSERT INTO study_availability (student_id, study_date, hours, source)
       VALUES ($1, $2, 2, 'individual'), ($1, $3, 2, 'individual'), ($1, $4, 2, 'individual'), ($1, $5, 2, 'individual')`,
      [studentId, monday, tuesday, wednesday, thursday]
    );
  });

  afterAll(async () => {
    const pool = getPool();
    await pool.query('DELETE FROM students WHERE id = ANY($1::uuid[])', [[studentId, otherStudentId]]);
    await closePool();
  });

  it('validates positive half-hour edit values', () => {
    expect(validateAllocationBody({ hours: 2 })).toEqual({ ok: true, hours: 2, version: null });
    expect(validateAllocationBody({ hours: 0 })).toMatchObject({ ok: false });
    expect(validateAllocationBody({ hours: 1.25 })).toMatchObject({ ok: false });
    expect(validateAllocationBody({ hours: 2, version: 0 })).toMatchObject({ ok: false });
  });

  it('shows R1-B daily suggestions and neutral facts, then saves an override with a version check', async () => {
    const initial = await getAssignmentAllocation(studentId, assignmentA);
    expect(initial?.suggested).toEqual([{ date: monday, hours: 2 }, { date: tuesday, hours: 2 }]);
    expect(initial?.suggestions).toHaveLength(2);
    expect(initial?.suggestions[0]?.text).toMatch(/Add 2 h of availability/);
    expect(initial?.suggestions[1]?.text).toMatch(/Review the effort entered for A/);

    const saved = await saveAssignmentAllocation({ studentId, assignmentId: assignmentA, date: wednesday, body: { hours: 2 }, recalculate: recalculateStudentPlan });
    expect(saved.kind).toBe('ok');
    if (saved.kind !== 'ok') return;
    expect(saved.override).toMatchObject({ date: wednesday, hours: 2, version: 1 });
    expect(saved.allocation.shortageHours).toBe(2);
    expect(saved.allocation.state).toBe('shortage');
    expect(saved.allocation.suggested).toEqual([{ date: monday, hours: 2 }, { date: wednesday, hours: 2 }]);

    const rejected = await saveAssignmentAllocation({ studentId, assignmentId: assignmentA, date: wednesday, body: { hours: 3, version: 1 }, recalculate: recalculateStudentPlan });
    expect(rejected).toEqual({ kind: 'over_capacity', availableHours: 2 });
    const unchanged = await getAssignmentAllocation(studentId, assignmentA);
    expect(unchanged?.overrides).toContainEqual({ assignmentId: assignmentA, date: wednesday, hours: 2, version: 1 });
    expect(unchanged?.shortageHours).toBe(2);

    const stale = await saveAssignmentAllocation({ studentId, assignmentId: assignmentA, date: wednesday, body: { hours: 1, version: 9 }, recalculate: recalculateStudentPlan });
    expect(stale.kind).toBe('version_conflict');
  });

  it('preserves and flags an override when availability is lowered, and scopes reads/writes to the Student', async () => {
    const pool = getPool();
    await pool.query('UPDATE study_availability SET hours = 1 WHERE student_id = $1 AND study_date = $2', [studentId, wednesday]);
    const view = await getAssignmentAllocation(studentId, assignmentA);
    expect(view?.overrides).toContainEqual({ assignmentId: assignmentA, date: wednesday, hours: 2, version: 1 });
    expect(view?.overAllocatedDates).toContain(wednesday);
    expect(view?.days.find((day) => day.date === wednesday)?.overAllocated).toBe(true);

    expect(await getAssignmentAllocation(studentId, otherAssignmentId)).toBeNull();
    const forbidden = await saveAssignmentAllocation({ studentId, assignmentId: otherAssignmentId, date: wednesday, body: { hours: 1 }, recalculate: recalculateStudentPlan });
    expect(forbidden.kind).toBe('not_found');
  });
});
