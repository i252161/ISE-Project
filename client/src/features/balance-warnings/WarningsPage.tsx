import { useEffect, useState } from 'react';
import { fetchWarnings, WARNING_LABEL, type BalanceWarning } from './api';

export function WarningsPage() {
  const [warnings, setWarnings] = useState<BalanceWarning[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetchWarnings()
      .then((data) => live && setWarnings(data.warnings))
      .catch((err: Error) => live && setError(err.message));
    return () => { live = false; };
  }, []);

  if (error) return <p role="alert">{error}</p>;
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
