import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAssignment,
  formatDay,
  formatHours,
  formatTimestamp,
  NotFound,
  STATUS_LABEL,
  SUBMISSION_LABEL,
  type AssignmentDetail
} from './api';
import { muted, sampleBadge, slot } from './styles';
import { SubtasksSlot } from '../subtasks/SubtasksSlot';
import { WarningsSlot } from '../balance-warnings/WarningsSlot';
import { StudyTimerSlot } from '../study-timer/StudyTimerSlot'; // [S-15] assignment detail timer
import { ManualDeadlineSlot } from '../manual-deadline/ManualDeadlineSlot'; // [S-10] manual deadline editor
import { StatusSlot } from '../status/StatusSlot'; // [S-08] assignment status controls
import { StartByAssignmentSlot } from '../start-by/StartByPage';
import { RemainingHoursAssignmentSlot } from '../remaining-hours/RemainingHoursPage';

/**
 * E-05 read-only assignment detail (wireframes.md §4).
 *
 * The marked slots at the bottom belong to later slices (DL-55). A slice replaces ONLY its own
 * <section data-slice-slot="…"> line with its component, e.g. <SubtasksSlot assignment={a} />,
 * imported from client/src/features/<slice-name>/. Keep the data-slice-slot attribute.
 */
export function AssignmentDetailPage({ id }: { id: string }) {
  const [a, setA] = useState<AssignmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(() => {
    const sequence = ++requestSequence.current;
    setA(null);
    setError(null);
    fetchAssignment(id)
      .then((detail) => { if (sequence === requestSequence.current) setA(detail); })
      .catch((err: Error) => {
        if (sequence === requestSequence.current) setError(err instanceof NotFound ? 'This assignment does not exist.' : err.message);
      });
  }, [id]);

  useEffect(() => {
    load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  return (
    <section aria-labelledby="assignment-title">
      <p>
        <a href="#/assignments">← Assignments</a>
      </p>
      {error && <><p role="alert">{error}</p>{!(error === 'This assignment does not exist.') && <button type="button" onClick={load}>Try again</button>}</>}
      {!a && !error && <p>Loading…</p>}
      {a && (
        <>
          <h2 id="assignment-title">
            {a.title} — {a.course.name} {a.isSample && <span style={sampleBadge}>Sample data</span>}
          </h2>
          <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.3rem 1rem' }}>
            <dt>Official deadline</dt>
            <dd style={{ margin: 0 }}>{a.officialDeadline ? formatDay(a.officialDeadline) : <span style={muted}>No deadline</span>}</dd>
            <dt>Your deadline</dt>
            <dd style={{ margin: 0 }}>{formatDay(a.studentDeadline)}</dd>
            <dt>Status</dt>
            <dd style={{ margin: 0 }}>{STATUS_LABEL[a.status]}</dd>
            <dt>Submission</dt>
            <dd style={{ margin: 0 }}>{SUBMISSION_LABEL[a.submissionStatus]}</dd>
            <dt>Effort entered</dt>
            <dd style={{ margin: 0 }}>{formatHours(a.effortHours)}</dd>
            <dt>Latest remaining hours</dt>
            <dd style={{ margin: 0 }}>
              {a.latestRemainingHours
                ? `${formatHours(a.latestRemainingHours.remainingHours)} (reported ${formatTimestamp(a.latestRemainingHours.reportedAt)})`
                : '—'}
            </dd>
            <dt>Hours used for planning</dt>
            <dd style={{ margin: 0 }}>{formatHours(a.effectiveEffortHours)}</dd>
            <dt>Last activity</dt>
            <dd style={{ margin: 0 }}>{formatTimestamp(a.lastActivityAt)}</dd>
          </dl>
          {a.description && <p>{a.description}</p>}

          {/* --- E-03 shared assignment detail page: slice-owned slots (DL-55). One line each. --- */}
          <section data-slice-slot="S-03-start-by" style={slot}><StartByAssignmentSlot key={`${a.id}-${a.version}-${a.latestRemainingHours?.reportedAt ?? ''}`} assignmentId={a.id} onSaved={() => { void fetchAssignment(a.id).then(setA).catch(() => undefined); }} /></section>
          <section data-slice-slot="S-04-allocation" style={slot}><a href={`#/allocation/${encodeURIComponent(a.id)}`}>View and adjust daily allocation</a></section>
          <section data-slice-slot="S-07-remaining-hours" style={slot}><RemainingHoursAssignmentSlot key={`${a.id}-${a.version}-${a.latestRemainingHours?.reportedAt ?? ''}`} assignmentId={a.id} onSaved={() => { void fetchAssignment(a.id).then(setA).catch(() => undefined); }} /></section>
          <section data-slice-slot="S-08-status" style={slot}><StatusSlot key={a.id} assignmentId={a.id} status={a.status} submissionStatus={a.submissionStatus} isSample={a.isSample} version={a.version} onSaved={(next) => setA((current) => current ? { ...current, ...next } : current)} /></section>
          <section data-slice-slot="S-09-balance-warnings" style={slot}>
            <h3>Warnings</h3>
            <WarningsSlot assignmentId={a.id} />
          </section>

          <section data-slice-slot="S-10-student-deadline" style={slot}><ManualDeadlineSlot key={a.id} assignmentId={a.id} officialDeadline={a.officialDeadline} studentDeadline={a.studentDeadline} version={a.version} onSaved={(updated) => setA((current) => current ? { ...current, studentDeadline: updated.studentDeadline, applicableDeadline: updated.applicableDeadline, version: updated.version, planning: updated.planning } : current)} /></section>
          <section data-slice-slot="S-14-subtasks" style={slot}>
            <h3>Subtasks</h3>
            <SubtasksSlot assignmentId={a.id} />
          </section>
          <section data-slice-slot="S-15-study-timer" style={slot}><StudyTimerSlot assignmentId={a.id} /></section>
        </>
      )}
    </section>
  );
}
