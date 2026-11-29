import { useCallback, useEffect, useState } from 'react';
import { fetchWarnings, WARNING_LABEL, type BalanceWarning } from './api';

export function WarningsPage() {
  const [warnings, setWarnings] = useState<BalanceWarning[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    fetchWarnings()
      .then((data) => setWarnings(data.warnings))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) return <section><p role="alert">{error}</p><button type="button" onClick={load}>Try again</button></section>;
  if (!warnings) return <p>Loading warnings…</p>;

  return (
    <section aria-labelledby="warnings-heading">
      <h2 id="warnings-heading">Warnings</h2>
      {warnings.length === 0 ? (
        <p>No warnings.</p>
      ) : (
        <ul>
          {warnings.map((warning, index) => (
            <li key={`${warning.type}-${warning.assignmentId ?? warning.courseId}-${index}`}>
              <strong>{WARNING_LABEL[warning.type]}:</strong> {warning.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
