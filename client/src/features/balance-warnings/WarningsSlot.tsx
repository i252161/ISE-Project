import { useEffect, useState } from 'react';
import { fetchWarnings, WARNING_LABEL, type BalanceWarning } from './api';

export function WarningsSlot({ assignmentId }: { assignmentId: string }) {
  const [warnings, setWarnings] = useState<BalanceWarning[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetchWarnings()
      .then((data) => live && setWarnings(data.warnings.filter((warning) => warning.assignmentId === assignmentId)))
      .catch((err: Error) => live && setError(err.message));
    return () => { live = false; };
  }, [assignmentId]);

  if (error) return <p role="alert">{error}</p>;
  if (warnings.length === 0) return null;

  return (
    <ul>
      {warnings.map((warning, index) => (
        <li key={`${warning.type}-${index}`}>
          <strong>{WARNING_LABEL[warning.type]}:</strong> {warning.text}
        </li>
      ))}
    </ul>
  );
}
