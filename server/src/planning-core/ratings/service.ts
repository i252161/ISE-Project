import { ratings as ratingQueries, type CourseRecord } from '../../data-access/index';

const RATING_LABELS: Record<number, string> = {
  1: 'Very Low',
  2: 'Low',
  3: 'Moderate',
  4: 'High',
  5: 'Very High Confidence'
};

export interface RatedCourse extends CourseRecord {
  ratingLabel: string | null;
  needsRating: boolean;
}

export interface RatingValidationError {
  code: 'VALIDATION_ERROR';
  message: string;
  fieldErrors: Record<string, string>;
}

export function validateCourseRatingBody(body: unknown):
  | { ok: true; rating: number }
  | { ok: false; error: RatingValidationError } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request body must be a JSON object.',
        fieldErrors: { rating: 'Choose a whole-number confidence rating from 1 to 5.' }
      }
    };
  }
  const value = (body as Record<string, unknown>).rating;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Choose a whole-number confidence rating from 1 to 5.',
        fieldErrors: { rating: 'Choose a whole-number confidence rating from 1 to 5.' }
      }
    };
  }
  return { ok: true, rating: value };
}

export async function listCourses(studentId: string): Promise<RatedCourse[]> {
  const courses = await ratingQueries.listCourses(studentId);
  return courses.map((course) => ({
    ...course,
    ratingLabel: course.rating === null ? null : RATING_LABELS[course.rating] ?? null,
    needsRating: course.rating === null
  }));
}

export type SaveCourseRatingResult =
  | { kind: 'validation_error'; error: RatingValidationError }
  | { kind: 'not_found' }
  | { kind: 'ok'; courseId: string; rating: number; ratingLabel: string };

export async function saveCourseRating(studentId: string, courseId: string, body: unknown): Promise<SaveCourseRatingResult> {
  const parsed = validateCourseRatingBody(body);
  if (!parsed.ok) return { kind: 'validation_error', error: parsed.error };
  const saved = await ratingQueries.saveCourseRating(studentId, courseId, parsed.rating);
  if (!saved) return { kind: 'not_found' };
  return {
    kind: 'ok',
    courseId: saved.courseId,
    rating: saved.rating,
    ratingLabel: RATING_LABELS[saved.rating]!
  };
}
