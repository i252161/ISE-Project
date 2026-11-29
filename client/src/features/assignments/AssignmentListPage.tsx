import { useCallback, useEffect, useState } from 'react';
import { fetchAssignments, formatDay, STATUS_LABEL, SUBMISSION_LABEL, type AssignmentListItem } from './api';
import { cell, headCell, muted, sampleBadge, table } from './styles';
import { SearchControls } from '../search/SearchControls'; // [S-16] search, filter & sort

/** E-05 read-only assignment list (wireframes.md §3). S-16 adds search, filters and sort above the table. */
export function AssignmentListPage() {
  const [items, setItems] = useState<AssignmentListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setItems(null);
    fetchAssignments()
      .then(setItems)
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  const anySample = items?.some((a) => a.isSample) ?? false;

  return (
    <section aria-labelledby="assignments-title">
      <h2 id="assignments-title">
        Assignments {anySample && <span style={sampleBadge}>Sample data</span>}
      </h2>
      {anySample && (
        <p style={muted}>These courses and assignments are made-up sample data. They are not from Google Classroom.</p>
      )}
      {items && <SearchControls items={items} onResults={setItems} />}{/* [S-16] Search, filter & sort controls */}

      {error && <><p role="alert">Could not load assignments: {error}</p><button type="button" onClick={load}>Try again</button></>}
      {!items && !error && <p>Loading…</p>}
      {items && items.length === 0 && <p>No assignments to show.</p>}
      {items && items.length > 0 && (
        <>
          <p style={muted}>{items.length} assignments, sorted by deadline (no deadline last).</p>
          <table style={table}>
            <thead>
              <tr>
                <th style={headCell}>Assignment</th>
                <th style={headCell}>Course</th>
                <th style={headCell}>Deadline</th>
                <th style={headCell}>Status</th>
                <th style={headCell}>Submission</th>
                <th style={headCell}>Subtasks</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} data-status={a.status}>
                  <td style={cell}>
                    <a href={`#/assignments/${a.id}`}>{a.title}</a>
                  </td>
                  <td style={cell}>{a.course.name}</td>
                  <td style={cell}>
                    {a.applicableDeadline === null ? (
                      <span style={muted}>No deadline</span>
                    ) : (
                      <>
                        {formatDay(a.applicableDeadline)}
                        {a.officialDeadline === null && <span style={muted}> (your deadline)</span>}
                      </>
                    )}
                  </td>
                  <td style={cell}>
                    <span className={`status-badge status-${a.status}`}>{STATUS_LABEL[a.status]}</span>
                  </td>
                  <td style={cell}>{SUBMISSION_LABEL[a.submissionStatus]}</td>
                  <td style={cell}>
                    {a.subtaskTotal > 0 ? `${a.subtaskCompleted} of ${a.subtaskTotal}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
