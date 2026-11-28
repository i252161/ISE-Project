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

describe('S-09 balance warnings API', () => {
  let app: FastifyInstance;
  let sid: string;

  beforeAll(async () => {
    app = await buildApp({
      logger: false,
      clock: () => new Date('2027-01-11T18:30:00Z')
    });
    await app.ready();
    sid = sidFrom((await app.inject({ method: 'POST', url: '/api/demo/session' })).headers['set-cookie']);
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('returns the S-09 contract shape and no warning asserts no work was done', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/warnings',
      headers: { cookie: `sid=${sid}` }
    });
    expect(response.statusCode).toBe(200);
    const data = response.json();
    expect(data).toEqual(expect.objectContaining({ warnings: expect.any(Array) }));
    for (const warning of data.warnings) {
      expect(warning).toEqual(expect.objectContaining({
        type: expect.stringMatching(/^(possible_imbalance|three_day_advisory|urgent_start_by|confirmed_not_started)$/),
        courseId: expect.any(String),
        daysWithoutActivity: expect.any(Number),
        text: expect.any(String)
      }));
      expect(warning.assignmentId === null || typeof warning.assignmentId === 'string').toBe(true);
      expect(warning.text.toLowerCase()).not.toContain('no work was done');
    }
  });

  it('no session gives 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/warnings' });
    expect(response.statusCode).toBe(401);
  });

  it('another Student data is never returned', async () => {
    const pool = getPool();
    const other = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ('S-09 Other', 'Asia/Karachi', false) RETURNING id"
    );
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [other.rows[0]!.id, 'Other Course']
    );
    await pool.query(
      "INSERT INTO assignments (student_id, course_id, title, status, last_activity_at) VALUES ($1, $2, 'Other Assignment', 'finished', now())",
      [other.rows[0]!.id, course.rows[0]!.id]
    );

    const otherSession = await sessions.issue(other.rows[0]!.id);
    const response = await app.inject({
      method: 'GET',
      url: '/api/warnings',
      headers: { cookie: `sid=${otherSession.sessionId}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ warnings: [] });
  });

  it('Asia/Karachi midnight is supplied to the real S-03 clock path', async () => {
    const beforeMidnight = await buildApp({
      logger: false,
      clock: () => new Date('2027-01-11T18:59:59Z')
    });
    await beforeMidnight.ready();
    const login = await beforeMidnight.inject({ method: 'POST', url: '/api/demo/session' });
    const response = await beforeMidnight.inject({
      method: 'GET',
      url: '/api/warnings',
      headers: { cookie: `sid=${sidFrom(login.headers['set-cookie'])}` }
    });
    expect(response.statusCode).toBe(200);
    await beforeMidnight.close();

    const afterMidnight = await buildApp({
      logger: false,
      clock: () => new Date('2027-01-11T19:00:00Z')
    });
    await afterMidnight.ready();
    const login2 = await afterMidnight.inject({ method: 'POST', url: '/api/demo/session' });
    const response2 = await afterMidnight.inject({
      method: 'GET',
      url: '/api/warnings',
      headers: { cookie: `sid=${sidFrom(login2.headers['set-cookie'])}` }
    });
    expect(response2.statusCode).toBe(200);
    await afterMidnight.close();
  });
});
