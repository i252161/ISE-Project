import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../index';
import { closePool, getPool, runMigrations, sessions } from '../../data-access/index';

const ownCourseId = randomUUID();
const otherStudentId = randomUUID();
const otherCourseId = randomUUID();
let app: FastifyInstance;
let cookie: string;

describe('S-02 course rating routes', () => {
  beforeAll(async () => {
    const pool = getPool();
    await runMigrations(pool);
    const { sessionId } = await sessions.issue(sessions.demoStudentId);
    cookie = `sid=${sessionId}`;
    await pool.query(
      "INSERT INTO courses (id, student_id, name, code, is_sample) VALUES ($1, $2, 'S-02 Unrated course', 'S02', true)",
      [ownCourseId, sessions.demoStudentId]
    );
    await pool.query(
      "INSERT INTO students (id, display_name, time_zone) VALUES ($1, 'S-02 other student', 'Asia/Karachi')",
      [otherStudentId]
    );
    await pool.query(
      "INSERT INTO courses (id, student_id, name) VALUES ($1, $2, 'S-02 private course')",
      [otherCourseId, otherStudentId]
    );
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    const pool = getPool();
    await pool.query('DELETE FROM courses WHERE id = $1', [ownCourseId]);
    await pool.query('DELETE FROM students WHERE id = $1', [otherStudentId]);
    await closePool();
  });

  it('lists an unrated owned course with needsRating and the sample marker', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/courses', headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const courses = response.json().courses;
    expect(courses).toContainEqual(expect.objectContaining({
      id: ownCourseId, rating: null, ratingLabel: null, needsRating: true, isSample: true
    }));
    expect(courses.some((course: { id: string }) => course.id === otherCourseId)).toBe(false);
  });

  it('accepts all labels, then a read returns the saved rating', async () => {
    const labels = ['Very Low', 'Low', 'Moderate', 'High', 'Very High Confidence'];
    for (let rating = 1; rating <= 5; rating += 1) {
      const response = await app.inject({
        method: 'PUT', url: `/api/courses/${ownCourseId}/rating`, headers: { cookie }, payload: { rating }
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ courseId: ownCourseId, rating, ratingLabel: labels[rating - 1] });
    }
    const read = await app.inject({ method: 'GET', url: '/api/courses', headers: { cookie } });
    expect(read.json().courses.find((course: { id: string }) => course.id === ownCourseId)).toMatchObject({
      rating: 5, ratingLabel: 'Very High Confidence', needsRating: false
    });
  });

  it.each([0, 6, 2.5, '3'])('rejects invalid rating %s and keeps the previous rating', async (rating) => {
    await app.inject({ method: 'PUT', url: `/api/courses/${ownCourseId}/rating`, headers: { cookie }, payload: { rating: 4 } });
    const response = await app.inject({
      method: 'PUT', url: `/api/courses/${ownCourseId}/rating`, headers: { cookie }, payload: { rating }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.message).toMatch(/whole-number.*1 to 5/i);
    const read = await app.inject({ method: 'GET', url: '/api/courses', headers: { cookie } });
    expect(read.json().courses.find((course: { id: string }) => course.id === ownCourseId).rating).toBe(4);
  });

  it('returns 404 for another Student course and does not save a rating', async () => {
    const response = await app.inject({
      method: 'PUT', url: `/api/courses/${otherCourseId}/rating`, headers: { cookie }, payload: { rating: 3 }
    });
    expect(response.statusCode).toBe(404);
    const saved = await getPool().query('SELECT 1 FROM course_skill_ratings WHERE course_id = $1', [otherCourseId]);
    expect(saved.rowCount).toBe(0);
  });

  it('returns 401 without a session', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/courses' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PUT', url: `/api/courses/${ownCourseId}/rating`, payload: { rating: 3 } })).statusCode).toBe(401);
  });
});
