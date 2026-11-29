import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

interface Fixture {
  assignmentId: string;
  studentId: string;
  sid: string;
}

interface FixtureOptions {
  status?: 'not_started' | 'already_started' | 'finished';
  submissionStatus?: 'submitted' | 'not_submitted' | 'unavailable';
  lastActivityAt?: string | null;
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

describe('S-08 assignment status', () => {
  let app: FastifyInstance;
  let fixtureCount = 0;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  async function createFixture(options: FixtureOptions = {}): Promise<Fixture> {
    const pool = getPool();
    const label = `S-08-${Date.now()}-${fixtureCount++}`;
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ($1, 'Asia/Karachi', false) RETURNING id",
      [`${label} student`]
    );
    const studentId = student.rows[0]!.id;
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [studentId, `${label} course`]
    );
    const today = todayInKarachi(new Date());
    const assignment = await pool.query<{ id: string }>(
      `INSERT INTO assignments
         (student_id, course_id, title, official_deadline, status, submission_status,
          effort_hours, effort_updated_at, last_activity_at, is_sample)
       VALUES ($1, $2, $3, $4, $5, $6, 2, now(), $7, false)
       RETURNING id`,
      [studentId, course.rows[0]!.id, `${label} assignment`, addDays(today, 5),
        options.status ?? 'not_started', options.submissionStatus ?? 'unavailable',
        options.lastActivityAt ?? null]
    );
    for (let offset = 0; offset < 5; offset++) {
      await pool.query(
        `INSERT INTO study_availability (student_id, study_date, hours, source)
         VALUES ($1, $2, 2, 'individual')`,
        [studentId, addDays(today, offset)]
      );
    }
    const sid = (await sessions.issue(studentId)).sessionId;
    return { assignmentId: assignment.rows[0]!.id, studentId, sid };
  }

  function put(fixture: Fixture, body?: unknown, assignmentId = fixture.assignmentId) {
    return app.inject({
      method: 'PUT',
      url: `/api/assignments/${assignmentId}/status`,
      headers: { cookie: `sid=${fixture.sid}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { payload: body })
    });
  }

  function detail(sid: string, assignmentId: string) {
    return app.inject({ method: 'GET', url: `/api/assignments/${assignmentId}`, headers: { cookie: `sid=${sid}` } });
  }

  async function stored(assignmentId: string) {
    const row = await getPool().query<{
      status: string; submission_status: string; last_activity_at: Date | null; version: number;
    }>('SELECT status, submission_status, last_activity_at, version FROM assignments WHERE id = $1', [assignmentId]);
    return row.rows[0]!;
  }

  it('FR-09-AC3: confirming Already Started twice changes nothing', async () => {
    const fixture = await createFixture();
    const first = await put(fixture, { status: 'already_started', version: 1 });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ status: 'already_started', version: 2 });
    const afterFirst = await stored(fixture.assignmentId);

    const second = await put(fixture, { status: 'already_started', version: 2 });
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({ status: 'already_started', version: 2 });
    expect(second.json().lastActivityAt).toBe(first.json().lastActivityAt);

    const afterSecond = await stored(fixture.assignmentId);
    expect(afterSecond.version).toBe(afterFirst.version);
    expect(afterSecond.last_activity_at).toEqual(afterFirst.last_activity_at);
  });

  it('FR-09-AC6: the latest choice wins, in both orders', async () => {
    const fixture = await createFixture();
    const notStarted = await put(fixture, { status: 'not_started', version: 1 });
    expect(notStarted.json()).toMatchObject({ status: 'not_started', version: 1 });

    const started = await put(fixture, { status: 'already_started', version: 1 });
    expect(started.json()).toMatchObject({ status: 'already_started', version: 2 });
    expect((await stored(fixture.assignmentId)).status).toBe('already_started');

    const reversed = await put(fixture, { status: 'not_started', version: 2 });
    expect(reversed.json()).toMatchObject({ status: 'not_started', version: 3 });
    expect((await stored(fixture.assignmentId)).status).toBe('not_started');
  });

  it('shows the same status to a second browser session of the same Student', async () => {
    const fixture = await createFixture();
    const otherSid = (await sessions.issue(fixture.studentId)).sessionId;
    await put(fixture, { status: 'finished', version: 1 });

    const fromOther = await detail(otherSid, fixture.assignmentId);
    expect(fromOther.statusCode).toBe(200);
    expect(fromOther.json()).toMatchObject({ status: 'finished', version: 2 });
  });

  it('FR-10-AC2: unavailable stays unavailable and is never turned into not submitted', async () => {
    const fixture = await createFixture({ submissionStatus: 'unavailable' });
    for (const [status, version] of [['already_started', 1], ['finished', 2], ['not_started', 3]] as const) {
      const response = await put(fixture, { status, version });
      expect(response.json().submissionStatus).toBe('unavailable');
    }
    const read = await detail(fixture.sid, fixture.assignmentId);
    expect(read.json().submissionStatus).toBe('unavailable');
    expect((await stored(fixture.assignmentId)).submission_status).toBe('unavailable');
  });

  it('FR-10-AC3: Finished and Submitted are independent and neither overrides the other', async () => {
    const finishedNotSubmitted = await createFixture({ submissionStatus: 'not_submitted' });
    const a = await put(finishedNotSubmitted, { status: 'finished', version: 1 });
    expect(a.json()).toMatchObject({ status: 'finished', submissionStatus: 'not_submitted' });

    const submittedUnfinished = await createFixture({ submissionStatus: 'submitted' });
    const b = await put(submittedUnfinished, { status: 'not_started', version: 1 });
    expect(b.json()).toMatchObject({ status: 'not_started', submissionStatus: 'submitted' });
    const c = await put(submittedUnfinished, { status: 'already_started', version: 1 });
    expect(c.json()).toMatchObject({ status: 'already_started', submissionStatus: 'submitted' });
    expect((await stored(submittedUnfinished.assignmentId)).submission_status).toBe('submitted');
  });

  it('DL-34: Already Started and Finished count as activity, Not Started does not', async () => {
    const fixture = await createFixture();
    const notStarted = await put(fixture, { status: 'already_started', version: 1 });
    const startedAt = notStarted.json().lastActivityAt as string;
    expect(startedAt).toEqual(expect.any(String));

    const back = await put(fixture, { status: 'not_started', version: 2 });
    expect(back.json().lastActivityAt).toBe(startedAt);

    const untouched = await createFixture();
    const stillNull = await put(untouched, { status: 'not_started', version: 1 });
    expect(stillNull.json().lastActivityAt).toBeNull();
    const none = await put(untouched, { status: 'already_started', version: 1 });
    const finished = await put(untouched, { status: 'finished', version: 2 });
    expect(none.json().lastActivityAt).toEqual(expect.any(String));
    expect(Date.parse(finished.json().lastActivityAt)).toBeGreaterThanOrEqual(Date.parse(none.json().lastActivityAt));
    expect((await stored(untouched.assignmentId)).last_activity_at).not.toBeNull();
  });

  it('returns a refreshed planning state: Finished is completed, and going back plans it again', async () => {
    const fixture = await createFixture();
    const finished = await put(fixture, { status: 'finished', version: 1 });
    expect(finished.json().planning).toMatchObject({ assignmentId: fixture.assignmentId, state: 'completed', startBy: null });

    const reopened = await put(fixture, { status: 'already_started', version: 2 });
    expect(reopened.json().planning.state).toBe('scheduled');
    expect(reopened.json().planning.startBy).toEqual(expect.any(String));
  });

  it('a stale version returns 409 VERSION_CONFLICT with the current values and changes nothing', async () => {
    const fixture = await createFixture();
    await put(fixture, { status: 'already_started', version: 1 });
    const before = await stored(fixture.assignmentId);

    const stale = await put(fixture, { status: 'finished', version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe('VERSION_CONFLICT');
    expect(stale.json().current).toMatchObject({ status: 'already_started', version: 2, submissionStatus: 'unavailable' });

    const after = await stored(fixture.assignmentId);
    expect(after).toEqual(before);
  });

  it('a stale version is refused even when it asks for the status already stored', async () => {
    const fixture = await createFixture();
    await put(fixture, { status: 'already_started', version: 1 });
    const stale = await put(fixture, { status: 'already_started', version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().current.version).toBe(2);
  });

  it('two writes with the same version: one succeeds, one gets 409, nothing is lost silently', async () => {
    const fixture = await createFixture();
    const [a, b] = await Promise.all([
      put(fixture, { status: 'already_started', version: 1 }),
      put(fixture, { status: 'finished', version: 1 })
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const loser = a.statusCode === 409 ? a : b;
    const winner = a.statusCode === 200 ? a : b;
    expect(loser.json().current.status).toBe(winner.json().status);
    expect((await stored(fixture.assignmentId)).version).toBe(2);
  });

  it('rejects a bad status, a missing version and a non-integer version without changing anything', async () => {
    const fixture = await createFixture();
    const before = await stored(fixture.assignmentId);
    const bodies: unknown[] = [
      { status: 'done', version: 1 },
      { status: '', version: 1 },
      { status: null, version: 1 },
      { version: 1 },
      { status: 'finished' },
      { status: 'finished', version: '1' },
      { status: 'finished', version: 1.5 },
      { status: 'finished', version: 0 },
      [],
      '"finished"'
    ];
    for (const body of bodies) {
      const response = await put(fixture, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    }
    const noBody = await put(fixture);
    expect(noBody.statusCode).toBe(400);
    expect(await stored(fixture.assignmentId)).toEqual(before);
  });

  it('does not accept submission status or other fields from the client', async () => {
    const fixture = await createFixture({ submissionStatus: 'unavailable' });
    const response = await put(fixture, {
      status: 'finished', version: 1, submissionStatus: 'submitted', lastActivityAt: '2020-01-01T00:00:00Z', version2: 9
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().submissionStatus).toBe('unavailable');
    expect(new Date(response.json().lastActivityAt).getFullYear()).toBeGreaterThan(2020);
  });

  it('returns 404 for an unknown id, a malformed id and another Student\'s assignment', async () => {
    const mine = await createFixture();
    const theirs = await createFixture();
    const unknown = await put(mine, { status: 'finished', version: 1 }, '00000000-0000-4000-8000-000000000000');
    expect(unknown.statusCode).toBe(404);
    const malformed = await put(mine, { status: 'finished', version: 1 }, 'not-a-uuid');
    expect(malformed.statusCode).toBe(404);
    const foreign = await put(mine, { status: 'finished', version: 1 }, theirs.assignmentId);
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().error.code).toBe('NOT_FOUND');
    expect((await stored(theirs.assignmentId)).status).toBe('not_started');
  });

  it('requires a session', async () => {
    const fixture = await createFixture();
    const response = await app.inject({
      method: 'PUT',
      url: `/api/assignments/${fixture.assignmentId}/status`,
      headers: { 'content-type': 'application/json' },
      payload: { status: 'finished', version: 1 }
    });
    expect(response.statusCode).toBe(401);
    expect((await stored(fixture.assignmentId)).status).toBe('not_started');
  });
});
