import { useEffect, useState } from 'react';

interface Course {
  id: string;
  name: string;
  code: string | null;
  rating: number | null;
  ratingLabel: string | null;
  needsRating: boolean;
  isSample: boolean;
}

const choices = [
  { rating: 1, label: 'Very Low' },
  { rating: 2, label: 'Low' },
  { rating: 3, label: 'Moderate' },
  { rating: 4, label: 'High' },
  { rating: 5, label: 'Very High Confidence' }
];

async function messageFrom(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? `Request failed (HTTP ${response.status}).`;
  } catch {
    return `Request failed (HTTP ${response.status}).`;
  }
}

export function CourseRatingsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [pageError, setPageError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function refreshCourses() {
    setPageError('');
    const response = await fetch('/api/courses', { credentials: 'same-origin' });
    if (!response.ok) throw new Error(await messageFrom(response));
    const body = await response.json() as { courses: Course[] };
    setCourses(body.courses);
  }

  async function retryLoad() {
    setLoading(true);
    try {
      await refreshCourses();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Could not load courses.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshCourses()
      .catch((error: unknown) => setPageError(error instanceof Error ? error.message : 'Could not load courses.'))
      .finally(() => setLoading(false));
  }, []);

  async function saveRating(course: Course, rating: number) {
    setSavingId(course.id);
    setErrors((current) => ({ ...current, [course.id]: '' }));
    try {
      const response = await fetch(`/api/courses/${encodeURIComponent(course.id)}/rating`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rating })
      });
      if (!response.ok) throw new Error(await messageFrom(response));
      await refreshCourses();
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [course.id]: error instanceof Error ? error.message : 'Could not save the rating.'
      }));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section aria-labelledby="course-ratings-title">
      <h2 id="course-ratings-title">Course ratings</h2>
      {pageError ? <><p role="alert">{pageError}</p><button type="button" disabled={loading} onClick={() => void retryLoad()}>{loading ? 'Loading…' : 'Try again'}</button></> : null}
      {loading ? <p>Loading courses…</p> : null}
      {!loading && courses.length === 0 && !pageError ? <p>No courses yet.</p> : null}
      <ul>
        {courses.map((course) => (
          <li key={course.id} style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ display: 'inline', marginRight: '0.75rem' }}>{course.name}</h3>
            {course.code ? <span>{course.code} </span> : null}
            {course.isSample ? <span aria-label="Sample data">Sample data</span> : null}
            {course.needsRating ? <p>Please rate your confidence for this course.</p> : null}
            <fieldset disabled={savingId === course.id}>
              <legend>{course.needsRating ? 'Choose a confidence rating' : `Current rating: ${course.ratingLabel}`}</legend>
              {choices.map(({ rating, label }) => (
                <label key={rating} style={{ display: 'inline-block', marginRight: '0.8rem' }}>
                  <input
                    type="radio"
                    name={`rating-${course.id}`}
                    value={rating}
                    checked={course.rating === rating}
                    onChange={() => void saveRating(course, rating)}
                  />
                  {rating} {label}
                </label>
              ))}
            </fieldset>
            {errors[course.id] ? <p role="alert">{errors[course.id]}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
