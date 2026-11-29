import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

type Submission = 'submitted' | 'not_submitted' | 'unavailable';

interface Seeded {
  sid: string;
  studentId: string;
  courseA: string;
  courseB: string;
  ids: Record<string, string>;
}

describe('S-16 search, filter and sort (GET /api/assignments)', () => {
  let app: FastifyInstance;
  let mine: Seeded;
  let other: Seeded;
  let counter = 0;

  async function seed(label: string): Promise<Seeded> {
    const pool = getPool();
    const tag = `S-16-${Date.now()}-${counter++}-${label}`;
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ($1, 'Asia/Karachi', false) RETURNING id",
      [`${tag} student`]
    );
    const studentId = student.rows[0]!.id;
    const course = async (name: string) =>
      (await pool.query<{ id: string }>('INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id', [studentId, name])).rows[0]!.id;
    const courseA = await course(`${tag} Programming`);
    const courseB = await course(`${tag} Databases`);
    const ids: Record<string, string> = {};
    const add = async (key: string, title: string, courseId: string, official: string | null, submission: Submission, student: string | null = null) => {
      const row = await pool.query<{ id: string }>(
        `INSERT INTO assignments (student_id, course_id, title, official_deadline, student_deadline, submission_status, is_sample)
         VALUES ($1, $2, $3, $4, $5, $6, false) RETURNING id`,
        [studentId, courseId, title, official, student, submission]
      );
      ids[key] = row.rows[0]!.id;
    };
    await add('lab3A', 'Lab 3', courseA, '2026-12-10', 'not_submitted');
    await add('lab3B', 'LAB 3 report', courseB, '2026-12-05', 'unavailable');
    await add('quiz', 'Quiz 2', courseA, '2026-12-01', 'submitted');
    await add('essay', 'Essay draft', courseB, '2026-12-11', 'not_submitted');
    await add('undatedLab', 'Lab 9 (no deadline)', courseA, null, 'unavailable');
    await add('ownDeadline', 'Project plan', courseB, null, 'not_submitted', '2026-12-08');
    const sid = (await sessions.issue(studentId)).sessionId;
    return { sid, studentId, courseA, courseB, ids };
  }

  async function list(who: Seeded, query = '') {
    const response = await app.inject({ method: 'GET', url: `/api/assignments${query}`, headers: { cookie: `sid=${who.sid}` } });
    return response;
  }

  function titles(body: { assignments: { title: string }[] }): string[] {
    return body.assignments.map((a) => a.title);
  }

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
    mine = await seed('mine');
    other = await seed('other');
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('no filters: the full list, sorted by deadline, undated last (FR-17-AC6, FR-17-E4)', async () => {
    const response = await list(mine);
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(titles(body)).toEqual(['Quiz 2', 'LAB 3 report', 'Project plan', 'Lab 3', 'Essay draft', 'Lab 9 (no deadline)']);
    expect(body.filters).toEqual({ q: '', courseId: null, submissionStatus: null, deadlineFrom: null, deadlineTo: null });
    expect(body.sort).toBe('deadline');
  });

  it('EP: "lab" finds every title containing it, ignoring letter case (FR-17-AC1, FR-17-E3)', async () => {
    const body = (await list(mine, '?q=lab')).json();
    expect(titles(body)).toEqual(['LAB 3 report', 'Lab 3', 'Lab 9 (no deadline)']);
    expect(titles((await list(mine, '?q=%20LaB%203%20')).json())).toEqual(['LAB 3 report', 'Lab 3']);
  });

  it('filters by course (FR-17-AC2)', async () => {
    const body = (await list(mine, `?courseId=${mine.courseB}`)).json();
    expect(titles(body)).toEqual(['LAB 3 report', 'Project plan', 'Essay draft']);
  });

  it('filters by submission status; unavailable is not not_submitted (FR-17-AC3, FR-17-AC9)', async () => {
    expect(titles((await list(mine, '?submissionStatus=not_submitted')).json())).toEqual(['Project plan', 'Lab 3', 'Essay draft']);
    expect(titles((await list(mine, '?submissionStatus=unavailable')).json())).toEqual(['LAB 3 report', 'Lab 9 (no deadline)']);
    expect(titles((await list(mine, '?submissionStatus=submitted')).json())).toEqual(['Quiz 2']);
  });

  it('BVA on the range: start date and end date included, the day after the end excluded (FR-17-AC4, DL-41)', async () => {
    expect(titles((await list(mine, '?deadlineFrom=2026-12-05&deadlineTo=2026-12-10')).json()))
      .toEqual(['LAB 3 report', 'Project plan', 'Lab 3']);
    // 2026-12-11 (Essay draft) is the day after the end date and is excluded; 2026-12-04 is the day before the start.
    expect(titles((await list(mine, '?deadlineFrom=2026-12-06&deadlineTo=2026-12-09')).json())).toEqual(['Project plan']);
    expect(titles((await list(mine, '?deadlineFrom=2026-12-10&deadlineTo=2026-12-10')).json())).toEqual(['Lab 3']);
  });

  it('a range uses the Student-entered deadline when there is no official one, and leaves undated assignments out (FR-17-E4)', async () => {
    const onlyFrom = titles((await list(mine, '?deadlineFrom=2026-12-01')).json());
    expect(onlyFrom).toContain('Project plan');
    expect(onlyFrom).not.toContain('Lab 9 (no deadline)');
    const onlyTo = titles((await list(mine, '?deadlineTo=2026-12-31')).json());
    expect(onlyTo).not.toContain('Lab 9 (no deadline)');
    expect(onlyTo).toHaveLength(5);
  });

  it('search and several filters combine: only assignments matching all of them (FR-17-AC5, FR-17-E2)', async () => {
    const body = (await list(mine, `?q=lab&courseId=${mine.courseA}&submissionStatus=not_submitted&deadlineFrom=2026-12-01&deadlineTo=2026-12-31`)).json();
    expect(titles(body)).toEqual(['Lab 3']);
    expect(body.filters).toEqual({
      q: 'lab', courseId: mine.courseA, submissionStatus: 'not_submitted', deadlineFrom: '2026-12-01', deadlineTo: '2026-12-31'
    });
  });

  it('a range that ends before it starts is rejected with a message (FR-17-E5)', async () => {
    const response = await list(mine, '?deadlineFrom=2026-12-10&deadlineTo=2026-12-09');
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
    expect(response.json().error.fieldErrors.deadlineTo).toMatch(/before the start date/);
  });

  it('rejects malformed filters', async () => {
    for (const query of [
      '?submissionStatus=late', '?deadlineFrom=2026-02-30', '?deadlineTo=tomorrow', '?courseId=abc',
      '?sort=title', '?q=a&q=b', `?q=${'x'.repeat(201)}`, '?colour=red'
    ]) {
      const response = await list(mine, query);
      expect(response.statusCode, query).toBe(400);
      expect(response.json().error.code, query).toBe('VALIDATION_ERROR');
    }
  });

  it('no match: 200 with an empty list (FR-17-AC8, FR-17-E1)', async () => {
    const response = await list(mine, '?q=nothing-matches-this');
    expect(response.statusCode).toBe(200);
    expect(response.json().assignments).toEqual([]);
  });

  it('empty filter values mean "not set", so clearing every filter gives the full list again (FR-17-AC7, FR-17-E8)', async () => {
    const cleared = (await list(mine, '?q=&courseId=&submissionStatus=&deadlineFrom=&deadlineTo=&sort=deadline')).json();
    expect(cleared.assignments).toHaveLength(6);
    expect(cleared.filters.q).toBe('');
  });

  it("never returns another Student's assignments, even with their course id", async () => {
    const all = (await list(mine)).json();
    const otherIds = Object.values(other.ids);
    expect(all.assignments.some((a: { id: string }) => otherIds.includes(a.id))).toBe(false);
    const foreignCourse = await list(mine, `?courseId=${other.courseA}`);
    expect(foreignCourse.statusCode).toBe(200);
    expect(foreignCourse.json().assignments).toEqual([]);
  });

  it('requires a session', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/assignments?q=lab' });
    expect(response.statusCode).toBe(401);
  });
});
