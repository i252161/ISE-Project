import { useEffect, useState } from 'react';
import { fetchAssignment, formatDay, formatHours, type AssignmentDetail } from '../assignments/api';

interface AllocationDay {
  date: string;
  availableHours: number | null;
  suggestedHours: number;
  overrideHours: number | null;
  overrideVersion: number | null;
  overAllocated: boolean;
}
interface AllocationView {
  assignmentId: string;
  today: string;
  applicableDeadline: string | null;
  suggested: Array<{ date: string; hours: number }>;
  overrides: Array<{ assignmentId: string; date: string; hours: number; version: number }>;
  days: AllocationDay[];
  state: string;
  shortageHours: number;
  suggestions: Array<{ text: string }>;
}

function hoursLabel(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

async function fetchAllocation(id: string): Promise<AllocationView> {
  const response = await fetch(`/api/assignments/${encodeURIComponent(id)}/allocation`, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error(response.status === 404 ? 'This assignment does not exist.' : `The server answered ${response.status}.`);
  return response.json() as Promise<AllocationView>;
}

export function AllocationPage({ assignmentId }: { assignmentId: string }) {
  const [assignment, setAssignment] = useState<AssignmentDetail | null>(null);
  const [allocation, setAllocation] = useState<AllocationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingDate, setSavingDate] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  async function refresh() {
    const [detail, view] = await Promise.all([fetchAssignment(assignmentId), fetchAllocation(assignmentId)]);
    setAssignment(detail);
    setAllocation(view);
    setValues(Object.fromEntries(view.days.map((day) => [day.date, day.overrideHours !== null ? String(day.overrideHours) : day.suggestedHours > 0 ? String(day.suggestedHours) : ''])));
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchAssignment(assignmentId), fetchAllocation(assignmentId)])
      .then(([detail, view]) => {
        if (!active) return;
        setAssignment(detail);
        setAllocation(view);
        setValues(Object.fromEntries(view.days.map((day) => [day.date, day.overrideHours !== null ? String(day.overrideHours) : day.suggestedHours > 0 ? String(day.suggestedHours) : ''])));
      })
      .catch((err: Error) => active && setError(err.message));
    return () => { active = false; };
  }, [assignmentId]);

  async function save(date: string) {
    const raw = values[date] ?? '';
    const hours = Number(raw);
    if (!raw || !Number.isFinite(hours)) {
      setNotice('Enter hours in 0.5-hour steps.');
      return;
    }
    const day = allocation?.days.find((item) => item.date === date);
    setSavingDate(date);
    setNotice(null);
    try {
      const response = await fetch(`/api/assignments/${encodeURIComponent(assignmentId)}/allocation/${date}`, {
        method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hours, ...(day?.overrideVersion !== null && day?.overrideVersion !== undefined ? { version: day.overrideVersion } : {}) })
      });
      const body = await response.json() as { error?: { message?: string }; current?: { hours?: number; version?: number } };
      if (response.status === 409) {
        setNotice(`This day changed elsewhere. The latest saved value is ${body.current?.hours ?? 'unavailable'} h. Reload before trying again.`);
        await refresh();
        return;
      }
      if (!response.ok) throw new Error(body.error?.message ?? `The server answered ${response.status}.`);
      await refresh();
      setNotice('Daily allocation saved.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save this allocation.');
    } finally {
      setSavingDate(null);
    }
  }

  if (error) return <section><h2>Daily allocation</h2><p role="alert">{error}</p><a href={`#/assignments/${assignmentId}`}>Back to assignment</a></section>;
  if (!assignment || !allocation) return <section><h2>Daily allocation</h2><p>Loading…</p></section>;

  return (
    <section aria-labelledby="allocation-title">
      <p><a href={`#/assignments/${assignmentId}`}>← Back to assignment</a></p>
      <h2 id="allocation-title">Daily allocation for {assignment.title}</h2>
      {allocation.days.some((day) => day.overAllocated) && <p role="alert">Some days are over-allocated. Saved hours were kept after availability changed.</p>}
      <p>{allocation.shortageHours > 0 ? `No start-by date — short by ${hoursLabel(allocation.shortageHours)}${allocation.applicableDeadline ? ` before ${new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${allocation.applicableDeadline}T00:00:00Z`))}` : ''}.` : 'The daily split below follows the current plan.'}</p>
      {notice && <p role="status">{notice}</p>}
      {allocation.days.length === 0 && <p>No known available days before this assignment’s deadline.</p>}
      {allocation.days.map((day) => (
        <form key={day.date} onSubmit={(event) => { event.preventDefault(); void save(day.date); }} style={{ display: 'grid', gridTemplateColumns: 'minmax(12rem, 1fr) minmax(6rem, 1fr) minmax(8rem, auto)', gap: '0.75rem', alignItems: 'center', margin: '0.5rem 0' }}>
          <label htmlFor={`allocation-${day.date}`}>{formatDay(day.date)}{day.overAllocated ? ' — over-allocated' : ''}</label>
          <span>Suggested {formatHours(day.suggestedHours)} · Available {formatHours(day.availableHours)}</span>
          <span>
            <input id={`allocation-${day.date}`} type="number" min="0.5" max="200" step="0.5" value={values[day.date] ?? ''} onChange={(event) => setValues((current) => ({ ...current, [day.date]: event.target.value }))} aria-label={`Hours on ${formatDay(day.date)}`} />{' '}
            <button type="submit" disabled={savingDate === day.date}>{savingDate === day.date ? 'Saving…' : day.overrideVersion === null ? 'Set hours' : 'Save hours'}</button>
          </span>
        </form>
      ))}
      {allocation.suggestions.length > 0 && <section aria-label="Suggestions"><h3>Suggestions</h3><div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>{allocation.suggestions.map((item) => <p key={item.text} style={{ margin: 0 }}>{item.text}</p>)}</div></section>}
    </section>
  );
}
