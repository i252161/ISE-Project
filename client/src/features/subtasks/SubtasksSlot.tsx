import { useEffect, useState } from 'react';
import {
  createSubtask,
  deleteSubtask,
  fetchSubtasks,
  patchSubtask,
  type ConflictPayload,
  type Subtask
} from './api';

export function SubtasksSlot({ assignmentId }: { assignmentId: string }) {
  const [items, setItems] = useState<Subtask[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [titleError, setTitleError] = useState('');
  const [conflictMessage, setConflictMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetchSubtasks(assignmentId)
      .then((rows) => live && setItems(rows))
      .catch((err: Error) => live && setLoadError(err.message));
    return () => { live = false; };
  }, [assignmentId]);

  async function addSubtask() {
    if (adding) return;
    setAdding(true);
    setTitleError('');
    setConflictMessage('');
    try {
      const created = await createSubtask(assignmentId, newTitle);
      setItems((current) => [...current, created].sort((a, b) => a.position - b.position));
      setNewTitle('');
    } catch (err) {
      const error = err as Error & { payload?: { error?: { fieldErrors?: Record<string, string> } } };
      setTitleError(error.payload?.error?.fieldErrors?.title ?? error.message);
    } finally {
      setAdding(false);
    }
  }

  async function saveRename(subtask: Subtask) {
    if (busyId) return;
    setBusyId(subtask.id);
    setTitleError('');
    setConflictMessage('');
    try {
      const saved = await patchSubtask(subtask.id, { title: editingTitle, version: subtask.version });
      setItems((current) => current.map((item) => item.id === saved.id ? saved : item));
      setEditingId(null);
      setEditingTitle('');
    } catch (err) {
      handlePatchError(err, subtask.id);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleSubtask(subtask: Subtask) {
    if (busyId) return;
    setBusyId(subtask.id);
    setTitleError('');
    setConflictMessage('');
    try {
      const saved = await patchSubtask(subtask.id, { isCompleted: !subtask.isCompleted, version: subtask.version });
      setItems((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (err) {
      handlePatchError(err, subtask.id);
    } finally {
      setBusyId(null);
    }
  }

  function handlePatchError(err: unknown, subtaskId: string) {
    const error = err as Error & { status?: number; payload?: ConflictPayload | { error?: { fieldErrors?: Record<string, string> } } };
    if (error.status === 409 && error.payload && 'current' in error.payload) {
      const latest = error.payload.current;
      setItems((current) => current.map((item) => item.id === subtaskId ? latest : item));
      setEditingId(null);
      setConflictMessage(`The latest saved value is "${latest.title}" — ${latest.isCompleted ? 'completed' : 'not completed'} (version ${latest.version}).`);
      return;
    }
    setTitleError(error.payload && 'error' in error.payload
      ? error.payload.error?.fieldErrors?.title ?? error.message
      : error.message);
  }

  async function removeSubtask(subtask: Subtask) {
    if (busyId || !window.confirm(`Delete “${subtask.title}”? This cannot be undone.`)) return;
    setBusyId(subtask.id);
    setConflictMessage('');
    setTitleError('');
    try {
      await deleteSubtask(subtask.id, subtask.version);
      setItems((current) => current.filter((item) => item.id !== subtask.id));
    } catch (err) {
      handlePatchError(err, subtask.id);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      {loadError && <p role="alert">{loadError}</p>}
      {items.length > 0 && (
        <ul>
          {items.map((subtask) => (
            <li key={subtask.id}>
              <input
                type="checkbox"
                checked={subtask.isCompleted}
                disabled={busyId !== null}
                onChange={() => void toggleSubtask(subtask)}
                aria-label={`Mark ${subtask.title} ${subtask.isCompleted ? 'not completed' : 'completed'}`}
              />
              {editingId === subtask.id ? (
                <>
                  <input
                    value={editingTitle}
                    onChange={(event) => setEditingTitle(event.target.value)}
                    aria-label={`Rename ${subtask.title}`}
                  />
                  <button type="button" disabled={busyId !== null} onClick={() => void saveRename(subtask)}>Save</button>
                  <button type="button" disabled={busyId !== null} onClick={() => setEditingId(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <span>{subtask.title}</span>
                  <button type="button" disabled={busyId !== null} onClick={() => {
                    setEditingId(subtask.id);
                    setEditingTitle(subtask.title);
                    setTitleError('');
                  }}>Edit</button>
                </>
              )}
              <button type="button" disabled={busyId !== null} onClick={() => void removeSubtask(subtask)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && <p>No subtasks.</p>}
      <div>
        <label>
          New subtask
          <input
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            placeholder="New subtask"
          />
        </label>
        <button type="button" disabled={adding} onClick={() => void addSubtask()}>{adding ? 'Adding…' : 'Add'}</button>
        {titleError && <p role="alert">{titleError}</p>}
        {conflictMessage && <p role="alert">{conflictMessage}</p>}
      </div>
    </div>
  );
}
