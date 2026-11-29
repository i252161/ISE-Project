import { useState, type CSSProperties } from 'react';
import { STATUS_LABEL, SUBMISSION_LABEL, type Status, type SubmissionStatus } from '../assignments/api';
import { muted, sampleBadge } from '../assignments/styles';
import { saveStatus, StatusError, type StatusResponse, type StatusSnapshot } from './api';

interface Props {
  assignmentId: string;
  status: Status;
  submissionStatus: SubmissionStatus;
  isSample: boolean;
  version: number;
  onSaved: (next: StatusSnapshot & { planning?: StatusResponse['planning'] }) => void;
}

const CHOICES: Status[] = ['not_started', 'already_started', 'finished'];

const buttonBase: CSSProperties = {
  padding: '0.4rem 0.8rem',
  marginRight: '0.5rem',
  border: '1px solid #94a3b8',
  borderRadius: 6,
  background: '#fff',
  color: '#0f172a',
  cursor: 'pointer'
};

const buttonActive: CSSProperties = {
  ...buttonBase,
  background: '#1e293b',
  color: '#fff',
  borderColor: '#1e293b',
  fontWeight: 600
};

export function StatusSlot({ assignmentId, status, submissionStatus, isSample, version, onSaved }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function choose(next: Status) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const saved = await saveStatus(assignmentId, next, version);
      onSaved({
        status: saved.status,
        submissionStatus: saved.submissionStatus,
        lastActivityAt: saved.lastActivityAt,
        version: saved.version,
        planning: saved.planning
      });
      setNotice(`Saved: ${STATUS_LABEL[saved.status]}. ${saved.planning.message}`);
    } catch (cause) {
      if (cause instanceof StatusError && cause.code === 'VERSION_CONFLICT' && cause.current) {
        onSaved(cause.current);
        setError(`${cause.message} It now shows ${STATUS_LABEL[cause.current.status]}. Choose again if you still want to change it.`);
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save the status.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3>Status</h3>
      <div role="group" aria-label="Assignment status">
        {CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            style={choice === status ? buttonActive : buttonBase}
            aria-pressed={choice === status}
            disabled={busy}
            onClick={() => choose(choice)}
          >
            {STATUS_LABEL[choice]}
          </button>
        ))}
      </div>
      <p>
        <strong>Submitted:</strong> {SUBMISSION_LABEL[submissionStatus]}
        {submissionStatus === 'unavailable' && <span style={muted}> (no submission data)</span>}{' '}
        {isSample && <span style={sampleBadge}>Sample data</span>}
      </p>
      <p style={muted}>
        Finished is your own mark. Submitted is shown separately and one does not change the other.
        {isSample && ' In this version Submitted comes from sample data, not from Google Classroom.'}
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
