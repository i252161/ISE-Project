import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

interface Fixture {
  assignmentId: string;
  studentId: string;
  sid: string;
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
}

function todayInKarachi(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

describe('S-10 Student-entered deadline', () => {
  let app: FastifyInstance;
  let now = new Date();
  let fixtureCount = 0;

  beforeAll(async () => {
    app = await buildApp({ logger: false, clock: () => new Date(now) });
    await app.ready();
  });

  beforeEach(() => {
    now = new Date();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function createFixture(options: {
    studentDeadline?: string | null;
    officialDeadline?: string | null;
    effortHours?: number | null;
    availability?: Array<{ date: string; hours: number }>;
  } = {}): Promise<Fixture> {
    const pool = getPool();
    const label = `S-10-${Date.now()}-${fixtureCount++}`;
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ($1, 'Asia/Karachi', false) RETURNING id",
      [`${label} student`]
    );
    const studentId = student.rows[0]!.id;
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [studentId, `${label} course`]
    );
    const assignment = await pool.query<{ id: string }>(
      `INSERT INTO assignments
         (student_id, course_id, title, official_deadline, student_deadline, status,
          submission_status, effort_hours, effort_updated_at, is_sample)
       VALUES ($1, $2, $3, $4, $5, 'not_started', 'not_submitted', $6, now(), false)
       RETURNING id`,
      [studentId, course.rows[0]!.id, `${label} assignment`, options.officialDeadline ?? null,
        options.studentDeadline ?? null, options.effortHours === undefined ? 4 : options.effortHours]
    );
    for (const day of options.availability ?? []) {
      await pool.query(
        `INSERT INTO study_availability (student_id, study_date, hours, source)
         VALUES ($1, $2, $3, 'individual')`,
        [studentId, day.date, day.hours]
      );
    }
    const sid = (await sessions.issue(studentId)).sessionId;
    return { assignmentId: assignment.rows[0]!.id, studentId, sid };
  }

  function put(fixture: Fixture, body?: unknown) {
    return app.inject({
      method: 'PUT',
      url: `/api/assignments/${fixture.assignmentId}/student-deadline`,
      headers: { cookie: `sid=${fixture.sid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { payload: body })
    });
  }

  function get(fixture: Fixture, url: string) {
    return app.inject({ method: 'GET', url, headers: { cookie: `sid=${fixture.sid}` } });
  }

  it('BVA: rejects yesterday, accepts today as shortage, and accepts tomorrow', async () => {
    const fixture = await createFixture();
    const today = todayInKarachi(now);
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);

    const undatedList = await get(fixture, '/api/assignments');
    expect(undatedList.json().assignments.find((item: { id: string }) => item.id === fixture.assignmentId)).toMatchObject({
      studentDeadline: null,
      applicableDeadline: null
    });

    const rejected = await put(fixture, { deadline: yesterday, version: 1 });
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json().error).toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { deadline: expect.any(String) }
    });
    expect(rejected.json().error.message).toContain('today or a future date');

    const todayResult = await put(fixture, { deadline: today, version: 1 });
    expect(todayResult.statusCode).toBe(200);
    expect(todayResult.json()).toMatchObject({
      studentDeadline: today,
      applicableDeadline: today,
      version: 2,
      planning: { state: 'shortage', startBy: null }
    });

    const tomorrowResult = await put(fixture, { deadline: tomorrow, version: 2 });
    expect(tomorrowResult.statusCode).toBe(200);
    expect(tomorrowResult.json()).toMatchObject({
      studentDeadline: tomorrow,
      applicableDeadline: tomorrow,
      version: 3
    });
  });

  it('rejects null, blank, missing and invalid dates without changing the deadline, version or plan', async () => {
    const today = todayInKarachi(now);
    const fixture = await createFixture({
      studentDeadline: addDays(today, 2),
      availability: [
        { date: today, hours: 2 },
        { date: addDays(today, 1), hours: 2 }
      ]
    });
    const beforeDetail = await get(fixture, `/api/assignments/${fixture.assignmentId}`);
    const beforePlanning = await get(fixture, '/api/planning');
    const currentPlan = beforePlanning.json().assignments.find((item: { assignmentId: string }) => item.assignmentId === fixture.assignmentId);

    for (const body of [
      { deadline: null, version: 1 },
      { deadline: '', version: 1 },
      { version: 1 },
      { deadline: '2026-02-30', version: 1 }
    ]) {
      const response = await put(fixture, body);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
      expect(response.json().error.message).toBeTruthy();
    }

    const row = await getPool().query<{ student_deadline: string; version: number }>(
      "SELECT to_char(student_deadline, 'YYYY-MM-DD') AS student_deadline, version FROM assignments WHERE id = $1",
      [fixture.assignmentId]
    );
    const afterDetail = await get(fixture, `/api/assignments/${fixture.assignmentId}`);
    const afterPlanning = await get(fixture, '/api/planning');
    const afterPlan = afterPlanning.json().assignments.find((item: { assignmentId: string }) => item.assignmentId === fixture.assignmentId);

    expect(row.rows[0]).toEqual({ student_deadline: addDays(today, 2), version: 1 });
    expect(afterDetail.json().studentDeadline).toBe(beforeDetail.json().studentDeadline);
    expect(afterPlan).toEqual(currentPlan);
    const list = await get(fixture, '/api/assignments');
    expect(list.json().assignments.some((item: { id: string }) => item.id === fixture.assignmentId)).toBe(true);
  });

  it('changes only the current deadline and recalculates a different start-by result', async () => {
    const today = todayInKarachi(now);
    const fixture = await createFixture({
      studentDeadline: addDays(today, 2),
      availability: [
        { date: today, hours: 2 },
        { date: addDays(today, 1), hours: 2 }
      ]
    });
    const beforePlan = await get(fixture, '/api/planning');
    const before = beforePlan.json().assignments.find((item: { assignmentId: string }) => item.assignmentId === fixture.assignmentId);
    expect(before).toMatchObject({ state: 'scheduled', startBy: today });

    const changed = await put(fixture, { deadline: addDays(today, 1), version: 1 });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      studentDeadline: addDays(today, 1),
      version: 2,
      planning: { state: 'shortage', startBy: null, shortageHours: 2 }
    });

    const row = await getPool().query<{ student_deadline: string; version: number; assignment_count: string }>(
      `SELECT to_char(student_deadline, 'YYYY-MM-DD') AS student_deadline, version,
              (SELECT count(*) FROM assignments WHERE id = $1) AS assignment_count
         FROM assignments WHERE id = $1`,
      [fixture.assignmentId]
    );
    expect(row.rows[0]).toEqual({ student_deadline: addDays(today, 1), version: 2, assignment_count: '1' });
  });

  it('returns 409 with current data on a stale version and leaves the plan unchanged', async () => {
    const today = todayInKarachi(now);
    const fixture = await createFixture({
      availability: [{ date: today, hours: 2 }, { date: addDays(today, 1), hours: 2 }]
    });
    const saved = await put(fixture, { deadline: addDays(today, 2), version: 1 });
    expect(saved.statusCode).toBe(200);
    const planBefore = await get(fixture, '/api/planning');
    const currentPlan = planBefore.json().assignments.find((item: { assignmentId: string }) => item.assignmentId === fixture.assignmentId);

    const stale = await put(fixture, { deadline: addDays(today, 3), version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({
      error: { code: 'VERSION_CONFLICT' },
      current: { studentDeadline: addDays(today, 2), version: 2 }
    });
    const planAfter = await get(fixture, '/api/planning');
    expect(planAfter.json().assignments.find((item: { assignmentId: string }) => item.assignmentId === fixture.assignmentId)).toEqual(currentPlan);
  });

  it('does not permit a manual deadline when an official deadline exists', async () => {
    const today = todayInKarachi(now);
    const fixture = await createFixture({ officialDeadline: addDays(today, 4) });
    const response = await put(fixture, { deadline: addDays(today, 2), version: 1 });
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('DEADLINE_NOT_EDITABLE');
    const row = await getPool().query<{ student_deadline: string | null; version: number }>(
      'SELECT student_deadline, version FROM assignments WHERE id = $1',
      [fixture.assignmentId]
    );
    expect(row.rows[0]).toEqual({ student_deadline: null, version: 1 });
  });
});
