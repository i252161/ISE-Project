import type { Pool } from 'pg';

export interface CourseRecord {
  id: string;
  name: string;
  code: string | null;
  rating: number | null;
  isSample: boolean;
}

export interface CourseRatingRecord {
  courseId: string;
  rating: number;
}

export function createRatingsQueries(getPool: () => Pool) {
  return {
    async listCourses(studentId: string): Promise<CourseRecord[]> {
      const result = await getPool().query<{
        id: string;
        name: string;
        code: string | null;
        rating: number | null;
        is_sample: boolean;
      }>(
        `SELECT c.id, c.name, c.code, r.rating, c.is_sample
         FROM courses c
         LEFT JOIN course_skill_ratings r
           ON r.student_id = c.student_id AND r.course_id = c.id
         WHERE c.student_id = $1
         ORDER BY c.name, c.id`,
        [studentId]
      );
      return result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        rating: row.rating === null ? null : Number(row.rating),
        isSample: row.is_sample
      }));
    },

    async saveCourseRating(studentId: string, courseId: string, rating: number): Promise<CourseRatingRecord | null> {
      const result = await getPool().query<{ course_id: string; rating: number }>(
        `INSERT INTO course_skill_ratings (student_id, course_id, rating)
         SELECT c.student_id, c.id, $3
         FROM courses c
         WHERE c.id = $2 AND c.student_id = $1
         ON CONFLICT (student_id, course_id)
         DO UPDATE SET rating = EXCLUDED.rating, updated_at = now()
         RETURNING course_id, rating`,
        [studentId, courseId, rating]
      );
      const row = result.rows[0];
      return row ? { courseId: row.course_id, rating: Number(row.rating) } : null;
    }
  };
}
