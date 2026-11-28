import { useEffect, useState } from 'react';
import {
  fetchStudyTimer,
  pauseStudyTimer,
  resumeStudyTimer,
  startStudyTimer,
  stopStudyTimer,
  type TimerSession,
  type TimerSnapshot
} from './api';

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
}

interface RequestError extends Error {
  status?: number;
  code?: string;
  payload?: { current?: TimerSession };
}

export function StudyTimerSlot({ assignmentId }: { assignmentId: string }) {
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    let requestInFlight = false;
    setSnapshot(null);
    setLoadError('');

    const refresh = async () => {
      if (!live || requestInFlight) return;
      requestInFlight = true;
      try {
        const current = await fetchStudyTimer(assignmentId);
        if (live) {
          setSnapshot(current);
          setLoadError('');
        }
      } catch (err) {
        if (live) setLoadError((err as Error).message);
      } finally {
        requestInFlight = false;
      }
    };

    void refresh();
    const poll = window.setInterval(() => void refresh(), 1000);
    return () => {
      live = false;
      window.clearInterval(poll);
    };
  }, [assignmentId]);

  async function update(action: () => Promise<unknown>) {
    setSaving(true);
    setActionMessage('');
    try {
      await action();
      setSnapshot(await fetchStudyTimer(assignmentId));
    } catch (err) {
      const error = err as RequestError;
      if (error.status === 409 && error.code === 'VERSION_CONFLICT') {
        setActionMessage('This timer changed on another device. The latest server state is shown.');
        try {
          setSnapshot(await fetchStudyTimer(assignmentId));
        } catch (refreshError) {
          setLoadError((refreshError as Error).message);
        }
      } else if (error.status === 409 && error.code === 'TIMER_ALREADY_PAUSED') {
        setActionMessage('This assignment already has a paused timer, probably from another device. The latest state is shown.');
        try {
          setSnapshot(await fetchStudyTimer(assignmentId));
        } catch (refreshError) {
          setLoadError((refreshError as Error).message);
        }
      } else if (error.status === 409 && error.code === 'TIMER_ALREADY_RUNNING') {
        setActionMessage('A timer is already running. Pause or stop it before starting or resuming another.');
        try {
          setSnapshot(await fetchStudyTimer(assignmentId));
        } catch (refreshError) {
          setLoadError((refreshError as Error).message);
        }
      } else {
        setActionMessage(error.message);
      }
    } finally {
      setSaving(false);
    }
  }

  const active = snapshot?.activeSession ?? null;

  return (
    <section aria-labelledby="study-timer-heading">
      <h3 id="study-timer-heading">Study timer</h3>
      {loadError && <p role="alert">{loadError}</p>}
      {!snapshot && !loadError && <p>Loading timer…</p>}
      {snapshot && (
        <>
          <p>Recorded study time: <strong>{formatDuration(snapshot.totalRecordedSeconds)}</strong></p>
          {active && (
            <p aria-live="polite">
              {active.state === 'paused' ? 'Paused' : 'Running'} session: <strong>{formatDuration(active.elapsedSeconds)}</strong>
            </p>
          )}
          {active?.state === 'running' && (
            <>
              <button type="button" disabled={saving} onClick={() => void update(() => pauseStudyTimer(active.id, active.version))}>Pause</button>{' '}
              <button type="button" disabled={saving} onClick={() => void update(() => stopStudyTimer(active.id, active.version))}>Stop</button>
            </>
          )}
          {active?.state === 'paused' && (
            <>
              <button type="button" disabled={saving} onClick={() => void update(() => resumeStudyTimer(active.id, active.version))}>Resume</button>{' '}
              <button type="button" disabled={saving} onClick={() => void update(() => stopStudyTimer(active.id, active.version))}>Stop</button>
            </>
          )}
          {!active && (
            <button type="button" disabled={saving} onClick={() => void update(() => startStudyTimer(assignmentId))}>Start timer</button>
          )}
          {actionMessage && <p role="alert">{actionMessage}</p>}
        </>
      )}
    </section>
  );
}
