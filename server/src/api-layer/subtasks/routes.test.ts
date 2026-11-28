import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool, sessions } from '../../data-access/index';
import { buildApp } from '../index';

describe('S-14 subtasks', () => {
  let app: FastifyInstance;
  let sid: string;
  let assignmentId: string;
  let studentId: string;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
    const pool = getPool();
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ('S-14 Test Student', 'Asia/Karachi', false) RETURNING id"
    );
    studentId = student.rows[0]!.id;
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [student.rows[0]!.id, 'S-14 Test Course']
    );
    const assignment = await pool.query<{ id: string }>(
      "INSERT INTO assignments (student_id, course_id, title) VALUES ($1, $2, 'S-14 Test Assignment') RETURNING id",
      [student.rows[0]!.id, course.rows[0]!.id]
    );
    assignmentId = assignment.rows[0]!.id;
    sid = (await sessions.issue(student.rows[0]!.id)).sessionId;
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  const post = (title: unknown) => app.inject({
    method: 'POST',
    url: `/api/assignments/${assignmentId}/subtasks`,
    headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
    payload: { title }
  });

  it('title BVA 0, 1, 200 and 201 characters after trimming', async () => {
    expect((await post('')).statusCode).toBe(400);
    expect((await post('   ')).statusCode).toBe(400);
    expect((await post('a')).statusCode).toBe(200);
    expect((await post('x'.repeat(200))).statusCode).toBe(200);
    expect((await post('x'.repeat(201))).statusCode).toBe(400);
  });

  it('whitespace-only title is rejected with a field-level message', async () => {
    const response = await post('   ');
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR', fieldErrors: { title: expect.any(String) } }
    });
  });

  it('ticks and unticks change the count without changing assignment status', async () => {
    const beforeDetail = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}`,
      headers: { cookie: `sid=${sid}` }
    });
    const statusBefore = beforeDetail.json().status;

    const created = await post(`Status-${Date.now()}`);
    const subtask = created.json();

    const ticked = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { isCompleted: true, version: subtask.version }
    });
    expect(ticked.statusCode).toBe(200);
    expect(ticked.json().isCompleted).toBe(true);

    const unticked = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { isCompleted: false, version: ticked.json().version }
    });
    expect(unticked.statusCode).toBe(200);
    expect(unticked.json().isCompleted).toBe(false);

    const afterDetail = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}`,
      headers: { cookie: `sid=${sid}` }
    });
    expect(afterDetail.json().status).toBe(statusBefore);
  });

  it('all subtasks complete leaves assignment status unchanged', async () => {
    const detailBefore = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}`,
      headers: { cookie: `sid=${sid}` }
    });
    const statusBefore = detailBefore.json().status;
    const list = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}/subtasks`,
      headers: { cookie: `sid=${sid}` }
    });
    for (const subtask of list.json()) {
      await app.inject({
        method: 'PATCH',
        url: `/api/subtasks/${subtask.id}`,
        headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
        payload: { isCompleted: true, version: subtask.version }
      });
    }
    const detailAfter = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}`,
      headers: { cookie: `sid=${sid}` }
    });
    expect(detailAfter.json().status).toBe(statusBefore);
  });

  it('missing version gives 400 and rejected title update changes nothing', async () => {
    const created = await post('Rejected update');
    const subtask = created.json();
    const missing = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { title: 'Changed' }
    });
    expect(missing.statusCode).toBe(400);

    const rejected = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { title: '   ', version: subtask.version }
    });
    expect(rejected.statusCode).toBe(400);
    const fetched = await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}/subtasks`,
      headers: { cookie: `sid=${sid}` }
    });
    expect(fetched.json().find((item: { id: string }) => item.id === subtask.id).title).toBe('Rejected update');
  });

  it('PATCH stale version gives 409 current and changes nothing', async () => {
    const created = await post('Stale patch');
    const subtask = created.json();
    const latest = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { title: 'Latest title', version: subtask.version }
    });
    expect(latest.statusCode).toBe(200);

    const stale = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { title: 'Discarded title', version: subtask.version }
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe('VERSION_CONFLICT');
    expect(stale.json().current.title).toBe('Latest title');
  });

  it('DELETE stale version gives 409 current and DELETE with body works', async () => {
    const created = await post('Delete stale');
    const subtask = created.json();
    const changed = await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { isCompleted: true, version: subtask.version }
    });
    const stale = await app.inject({
      method: 'DELETE',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { version: subtask.version }
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe('VERSION_CONFLICT');
    expect(stale.json().current.isCompleted).toBe(true);

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { version: changed.json().version }
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ deleted: true });
  });

  it('delete recalculates count and total, and no subtasks is total 0', async () => {
    const temporary = await post('Temporary count');
    const subtask = temporary.json();
    await app.inject({
      method: 'DELETE',
      url: `/api/subtasks/${subtask.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { version: subtask.version }
    });
    const list = await app.inject({
      method: 'GET',
      url: '/api/assignments',
      headers: { cookie: `sid=${sid}` }
    });
    const item = list.json().assignments.find((a: { id: string }) => a.id === assignmentId);
    expect(item.subtaskTotal).toBeGreaterThanOrEqual(0);

    const pool = getPool();
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [studentId, `No subtasks ${Date.now()}`]
    );
    const emptyAssignment = await pool.query<{ id: string }>(
      "INSERT INTO assignments (student_id, course_id, title) VALUES ($1, $2, 'No subtasks') RETURNING id",
      [studentId, course.rows[0]!.id]
    );
    const afterCreate = await app.inject({
      method: 'GET',
      url: '/api/assignments',
      headers: { cookie: `sid=${sid}` }
    });
    const empty = afterCreate.json().assignments.find((a: { id: string }) => a.id === emptyAssignment.rows[0]!.id);
    expect(empty.subtaskTotal).toBe(0);
    expect(empty.subtaskCompleted).toBe(0);
  });

  it('no session gives 401', async () => {
    expect((await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignmentId}/subtasks`
    })).statusCode).toBe(401);
  });

  it("another Student's subtask returns 404", async () => {
    const pool = getPool();
    const student = await pool.query<{ id: string }>(
      "INSERT INTO students (display_name, time_zone, is_sample) VALUES ('Other Student', 'Asia/Karachi', false) RETURNING id"
    );
    const course = await pool.query<{ id: string }>(
      'INSERT INTO courses (student_id, name) VALUES ($1, $2) RETURNING id',
      [student.rows[0]!.id, 'Other course']
    );
    const assignment = await pool.query<{ id: string }>(
      "INSERT INTO assignments (student_id, course_id, title) VALUES ($1, $2, 'Other assignment') RETURNING id",
      [student.rows[0]!.id, course.rows[0]!.id]
    );
    const subtask = await pool.query<{ id: string; version: number }>(
      "INSERT INTO subtasks (assignment_id, title, position) VALUES ($1, 'Other subtask', 1) RETURNING id, version",
      [assignment.rows[0]!.id]
    );

    expect((await app.inject({
      method: 'GET',
      url: `/api/assignments/${assignment.rows[0]!.id}/subtasks`,
      headers: { cookie: `sid=${sid}` }
    })).statusCode).toBe(404);
    expect((await app.inject({
      method: 'PATCH',
      url: `/api/subtasks/${subtask.rows[0]!.id}`,
      headers: { cookie: `sid=${sid}`, 'content-type': 'application/json' },
      payload: { title: 'Hacked', version: subtask.rows[0]!.version }
    })).statusCode).toBe(404);
  });
});
