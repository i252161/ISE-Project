import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

function sidFrom(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  const match = /sid=([0-9a-f]{64})/.exec(header ?? '');
  if (!match) throw new Error(`no session cookie in: ${header}`);
  return match[1] as string;
}

describe('S-07 API: POST /api/assignments/:id/remaining-hours', () => {
  let app: FastifyInstance;
  let sid: string;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
    const login = await app.inject({ method: 'POST', url: '/api/demo/session' });
    sid = sidFrom(login.headers['set-cookie']);
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('returns 401 with no session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      payload: { remainingHours: 3 }
    });
    expect(res.statusCode).toBe(401);
  });

  it('returns 400 VALIDATION_ERROR for -0.5', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: -0.5 }
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for 200.5', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: 200.5 }
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for 1.25', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: 1.25 }
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for text value', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: 'five' }
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for missing remainingHours field', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000001/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: {}
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for an unknown assignment UUID', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/00000000-0000-0000-0000-000000000099/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: 3 }
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns 404 for a non-UUID assignment id', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/assignments/not-a-uuid/remaining-hours',
      headers: { cookie: `sid=${sid}` },
      payload: { remainingHours: 3 }
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns the saved report and planning result on success', async () => {
    // Use a Student of this test's own. Writing a report on the shared demo Student would set
    // last_activity_at to the real "now", which is older than the fixed sample date
    // (SAMPLE_DATA_TODAY), and break S-09's sample-demo test when it runs after this file.
    const pool = getPool();
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ('S-07 route test', 'Asia/Karachi', false) RETURNING id"
    );
    const studentId = student.rows[0]!.id;
    const course = await pool.query<{ id: string }>(
      "INSERT INTO courses (student_id, name) VALUES ($1, 'S-07 route test course') RETURNING id",
      [studentId]
    );
    const assignment = await pool.query<{ id: string }>(
      `INSERT INTO assignments (student_id, course_id, title, official_deadline, effort_hours, effort_updated_at, is_sample)
       VALUES ($1, $2, 'S-07 route test assignment', (now() + interval '10 days')::date, 4, now(), false)
       RETURNING id`,
      [studentId, course.rows[0]!.id]
    );
    const assignmentId = assignment.rows[0]!.id;
    const ownSid = (await sessions.issue(studentId)).sessionId;

    const res = await app.inject({
      method: 'POST',
      url: `/api/assignments/${assignmentId}/remaining-hours`,
      headers: { cookie: `sid=${ownSid}` },
      payload: { remainingHours: 2 }
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(typeof body.id).toBe('string');
    expect(body.assignmentId).toBe(assignmentId);
    expect(body.remainingHours).toBe(2);
    expect(typeof body.reportedAt).toBe('string');
    expect(body.planning).toBeDefined();
    expect(typeof body.planning.state).toBe('string');
  });
});
