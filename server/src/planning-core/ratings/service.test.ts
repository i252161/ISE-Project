import { describe, expect, it } from 'vitest';
import { validateCourseRatingBody } from './service';

describe('S-02 course rating validation', () => {
  it.each([1, 2, 3, 4, 5])('accepts the whole number %i', (rating) => {
    expect(validateCourseRatingBody({ rating })).toEqual({ ok: true, rating });
  });

  it.each([0, 6, 2.5, '3', null, undefined])('rejects invalid value %s', (rating) => {
    expect(validateCourseRatingBody({ rating })).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
  });

  it('rejects a non-object body with a useful message', () => {
    expect(validateCourseRatingBody('3')).toMatchObject({ ok: false, error: { message: expect.stringContaining('whole-number') } });
  });
});
