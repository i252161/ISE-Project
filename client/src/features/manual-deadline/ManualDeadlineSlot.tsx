import { useEffect, useState, type FormEvent } from 'react';
import { formatDay } from '../assignments/api';
import { ManualDeadlineError, saveStudentDeadline, type ManualDeadlineResponse } from './api';

interface Props {
  assignmentId: string;
  officialDeadline: string | null;
  studentDeadline: string | null;
  version: number;
  onSaved: (result: ManualDeadlineResponse) => void;
}

export function ManualDeadlineSlot({ assignmentId, officialDeadline, studentDeadline, version, onSaved }: Props) {
  const [date, setDate] = useState(studentDeadline ?? '');
  const [savedDate, setSavedDate] = useState(studentDeadline);
  const [currentVersion, setCurrentVersion] = useState(version);
  const [planning, setPlanning] = useState<ManualDeadlineResponse['planning'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Another slot (for example S-08 status or S-03 effort) can save the assignment and raise its
  // version. Follow the page's latest version so the next save is not refused as stale.
  useEffect(() => {
    setCurrentVersion(version);
  }, [version]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!date) {
      setError('Enter a deadline. A blank deadline cannot be saved.');
      return;
    }

    setBusy(true);
    try {
      const result = await saveStudentDeadline(assignmentId, date, currentVersion);
      setSavedDate(result.studentDeadline);
      setDate(result.studentDeadline);
      setCurrentVersion(result.version);
      setPlanning(result.planning);
      onSaved(result);
    } catch (cause) {
      if (cause instanceof ManualDeadlineError && cause.code === 'VERSION_CONFLICT') {
        setError(`${cause.message} Reload this assignment before trying again.`);
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save the deadline.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3>Student-entered deadline</h3>
      {officialDeadline !== null ? (
        <p>An official deadline exists. Student-entered deadlines are available only for undated assignments.</p>
      ) : (
        <>
          <p>
            <strong>Student-entered:</strong> {savedDate ? formatDay(savedDate) : 'No deadline set'}
          </p>
          <form onSubmit={submit}>
            <label htmlFor={`student-deadline-${assignmentId}`}>Choose a deadline (today or later)</label>{' '}
            <input
              id={`student-deadline-${assignmentId}`}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              disabled={busy}
            />{' '}
            <button type="submit" disabled={busy}>{busy ? 'Saving…' : savedDate ? 'Change deadline' : 'Save deadline'}</button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {planning && (
        <p role="status">
          {planning.startBy ? `Start-by: ${formatDay(planning.startBy)}. ` : ''}
          {planning.message}
        </p>
      )}
    </div>
  );
}
