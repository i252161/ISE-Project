import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { SUBMISSION_LABEL, type AssignmentListItem, type SubmissionStatus } from '../assignments/api';
import { muted } from '../assignments/styles';
import { hasActiveFilters, NO_FILTERS, searchAssignments, SearchError, type SearchFilters } from './api';

interface Props {
  /** Called with the matching assignments after a successful search; never called on an error. */
  onResults: (items: AssignmentListItem[]) => void;
  /** The list currently shown, used to offer the Student's courses in the course filter. */
  items: AssignmentListItem[] | null;
}

const form: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.5rem 1rem',
  alignItems: 'flex-end',
  margin: '0.75rem 0',
  padding: '0.75rem',
  border: '1px solid #e2e8f0',
  borderRadius: 6
};
const field: CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.9rem' };
const SUBMISSION_CHOICES: SubmissionStatus[] = ['submitted', 'not_submitted', 'unavailable'];

/** S-16: search by title, filter by course, submission status and deadline range, sorted by deadline. */
export function SearchControls({ onResults, items }: Props) {
  const [draft, setDraft] = useState<SearchFilters>(NO_FILTERS);
  const [applied, setApplied] = useState<SearchFilters>(NO_FILTERS);
  const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Remember every course seen in an unfiltered list, so filtering never hides a course choice.
  useEffect(() => {
    if (!items || hasActiveFilters(applied)) return;
    const byId = new Map<string, string>();
    for (const item of items) byId.set(item.course.id, item.course.name);
    setCourses([...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
  }, [items, applied]);

  async function run(next: SearchFilters) {
    setBusy(true);
    setError(null);
    try {
      const found = await searchAssignments(next);
      setApplied(next);
      onResults(found);
    } catch (cause) {
      // FR-17-E5: keep the previous results and say what was wrong.
      setError(cause instanceof SearchError ? cause.message : 'Could not search the assignments.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(draft);
  }

  function clearAll() {
    setDraft(NO_FILTERS);
    void run(NO_FILTERS);
  }

  const set = (name: keyof SearchFilters) => (value: string) => setDraft((current) => ({ ...current, [name]: value }));
  const active = hasActiveFilters(applied);

  return (
    <div>
      <form style={form} onSubmit={submit} role="search" aria-label="Search and filter assignments">
        <label style={field}>
          Search title
          <input type="search" value={draft.q} maxLength={200} placeholder="for example: lab" onChange={(e) => set('q')(e.target.value)} />
        </label>
        <label style={field}>
          Course
          <select value={draft.courseId} onChange={(e) => set('courseId')(e.target.value)}>
            <option value="">All courses</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label style={field}>
          Submission
          <select value={draft.submissionStatus} onChange={(e) => set('submissionStatus')(e.target.value)}>
            <option value="">Any</option>
            {SUBMISSION_CHOICES.map((s) => <option key={s} value={s}>{SUBMISSION_LABEL[s]}</option>)}
          </select>
        </label>
        <label style={field}>
          Deadline from
          <input type="date" value={draft.deadlineFrom} onChange={(e) => set('deadlineFrom')(e.target.value)} />
        </label>
        <label style={field}>
          Deadline to
          <input type="date" value={draft.deadlineTo} onChange={(e) => set('deadlineTo')(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>Search</button>
        <button type="button" disabled={busy} onClick={clearAll}>Clear all filters</button>
      </form>
      {error && <p role="alert">{error} The previous results are still shown.</p>}
      {active && items && items.length === 0 && (
        <p role="status">No matching assignments. Use "Clear all filters" to see every assignment.</p>
      )}
      {active && items && items.length > 0 && (
        <p style={muted} role="status">{items.length} matching. Both ends of a deadline range are included; assignments without a deadline are left out of a range.</p>
      )}
    </div>
  );
}
