import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

interface Fixture {
  assignmentId: string;
  studentId: string;
  sid: string;
}

describe('S-15 study timer', () => {
  let app: FastifyInstance;
  let now = new Date('2026-01-01T00:00:00.000Z');

  beforeAll(async () => {
    app = await buildApp({ logger: false, clock: () => new Date(now) });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function fixture(label: string, assignmentTitle = `${label} assignment`): Promise<Fixture> {
    const pool = getPool();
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
      `INSERT INTO assignments (student_id, course_id, title, status, effort_hours, effort_updated_at, last_activity_at)
       VALUES ($1, $2, $3, 'already_started', 4.0, $4, $4) RETURNING id`,
      [studentId, course.rows[0]!.id, assignmentTitle, new Date('2025-12-31T12:00:00.000Z')]
    );
    const sid = (await sessions.issue(studentId)).sessionId;
    return { assignmentId: assignment.rows[0]!.id, studentId, sid };
  }

  function inject(f: Fixture, method: 'GET' | 'POST', url: string, payload?: unknown) {
    return app.inject({
      method,
      url,
      headers: { cookie: `sid=${f.sid}`, 'content-type': 'application/json' },
      ...(payload === undefined ? {} : { payload })
    });
  }

  function advance(seconds: number): void {
    now = new Date(now.getTime() + seconds * 1000);
  }

  it('starts, pauses, resumes and saves server-calculated running time only', async () => {
    const f = await fixture('Lifecycle');
    const start = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    expect(start.statusCode).toBe(200);
    expect(start.json().activeSession).toMatchObject({ state: 'running', elapsedSeconds: 0, version: 1 });
    expect(start.json().activeSession.startedAt).toBe(now.toISOString());

    advance(5);
    const paused = await inject(f, 'POST', `/api/timer/${start.json().activeSession.id}/pause`, { version: 1 });
    expect(paused.statusCode).toBe(200);
    expect(paused.json().activeSession).toMatchObject({ state: 'paused', elapsedSeconds: 5, version: 2 });

    advance(7);
    const whilePaused = await inject(f, 'GET', `/api/assignments/${f.assignmentId}/timer`);
    expect(whilePaused.json().activeSession.elapsedSeconds).toBe(5);

    advance(3);
    const resumed = await inject(f, 'POST', `/api/timer/${start.json().activeSession.id}/resume`, { version: 2 });
    expect(resumed.statusCode).toBe(200);
    expect(resumed.json().activeSession).toMatchObject({ state: 'running', elapsedSeconds: 5, pausedSeconds: 10, version: 3 });

    advance(2);
    const stopped = await inject(f, 'POST', `/api/timer/${start.json().activeSession.id}/stop`, { version: 3 });
    expect(stopped.statusCode).toBe(200);
    expect(stopped.json()).toMatchObject({ session: { state: 'stopped', durationSeconds: 7, elapsedSeconds: 7 }, totalRecordedSeconds: 7 });

    const detail = await inject(f, 'GET', `/api/assignments/${f.assignmentId}`);
    expect(detail.json().timer).toMatchObject({ isRunning: false, totalRecordedSeconds: 7, activeSession: null });
    const assignment = await getPool().query<{ status: string; effort_hours: string; last_activity_at: Date }>(
      'SELECT status, effort_hours, last_activity_at FROM assignments WHERE id = $1',
      [f.assignmentId]
    );
    expect(assignment.rows[0]).toEqual({
      status: 'already_started',
      effort_hours: '4.0',
      last_activity_at: new Date('2025-12-31T12:00:00.000Z')
    });
  });

  it('saves a zero-second stop and enforces one running timer per student', async () => {
    const f = await fixture('Zero and unique');
    const second = await getPool().query<{ id: string }>(
      `INSERT INTO assignments (student_id, course_id, title)
       SELECT $1, course_id, 'Second assignment' FROM assignments WHERE id = $2 RETURNING id`,
      [f.studentId, f.assignmentId]
    );
    const started = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    const blocked = await inject(f, 'POST', `/api/assignments/${second.rows[0]!.id}/timer/start`, {});
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error.code).toBe('TIMER_ALREADY_RUNNING');

    const zeroStop = await inject(f, 'POST', `/api/timer/${started.json().activeSession.id}/stop`, { version: 1 });
    expect(zeroStop.json()).toMatchObject({ session: { durationSeconds: 0 }, totalRecordedSeconds: 0 });

    const firstAgain = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    const pause = await inject(f, 'POST', `/api/timer/${firstAgain.json().activeSession.id}/pause`, { version: 1 });
    expect(pause.statusCode).toBe(200);
    const whilePaused = await inject(f, 'POST', `/api/assignments/${second.rows[0]!.id}/timer/start`, {});
    expect(whilePaused.statusCode).toBe(200);
  });

  it('requires a current version and returns the latest state on a stale write', async () => {
    const f = await fixture('Version');
    const started = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    const sessionId = started.json().activeSession.id as string;
    const missing = await inject(f, 'POST', `/api/timer/${sessionId}/pause`, {});
    expect(missing.statusCode).toBe(400);
    const paused = await inject(f, 'POST', `/api/timer/${sessionId}/pause`, { version: 1 });
    expect(paused.statusCode).toBe(200);
    const stale = await inject(f, 'POST', `/api/timer/${sessionId}/resume`, { version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({
      error: { code: 'VERSION_CONFLICT' },
      current: { id: sessionId, state: 'paused', version: 2 }
    });
  });

  it('returns 404 for another Student and the active state survives a new app instance', async () => {
    const owner = await fixture('Owner');
    const other = await fixture('Other');
    const started = await inject(owner, 'POST', `/api/assignments/${owner.assignmentId}/timer/start`, {});
    advance(11);

    const denied = await inject(other, 'POST', `/api/timer/${started.json().activeSession.id}/pause`, { version: 1 });
    expect(denied.statusCode).toBe(404);

    const secondApp = await buildApp({ logger: false, clock: () => new Date(now) });
    const reopened = await secondApp.inject({
      method: 'GET',
      url: `/api/assignments/${owner.assignmentId}/timer`,
      headers: { cookie: `sid=${owner.sid}` }
    });
    expect(reopened.json().activeSession).toMatchObject({
      id: started.json().activeSession.id,
      state: 'running',
      elapsedSeconds: 11
    });
    await secondApp.close();
  });

  it('refuses a second session on an assignment that already has a paused one, so no time is orphaned', async () => {
    const f = await fixture('Orphan guard');
    const first = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    const firstId = first.json().activeSession.id as string;
    advance(60);
    const paused = await inject(f, 'POST', `/api/timer/${firstId}/pause`, { version: 1 });
    expect(paused.statusCode).toBe(200);

    advance(10);
    const second = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('TIMER_ALREADY_PAUSED');
    expect(second.json().current).toMatchObject({ id: firstId, state: 'paused', elapsedSeconds: 60 });

    const rows = await getPool().query('SELECT id FROM study_timer_sessions WHERE assignment_id = $1', [f.assignmentId]);
    expect(rows.rowCount).toBe(1);

    const resumed = await inject(f, 'POST', `/api/timer/${firstId}/resume`, { version: 2 });
    expect(resumed.statusCode).toBe(200);
    advance(30);
    const stopped = await inject(f, 'POST', `/api/timer/${firstId}/stop`, { version: 3 });
    expect(stopped.json()).toMatchObject({ session: { durationSeconds: 90 }, totalRecordedSeconds: 90 });
  });

  it('keeps TIMER_ALREADY_RUNNING when the same assignment already has a running session', async () => {
    const f = await fixture('Same assignment running');
    await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    const again = await inject(f, 'POST', `/api/assignments/${f.assignmentId}/timer/start`, {});
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('TIMER_ALREADY_RUNNING');
  });

  it('returns 404 when starting on an assignment that does not exist', async () => {
    const f = await fixture('Missing assignment');
    const res = await inject(f, 'POST', '/api/assignments/00000000-0000-4000-8000-000000000000/timer/start', {});
    expect(res.statusCode).toBe(404);
  });
});
