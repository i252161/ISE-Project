export type BalanceWarningType =
  | 'possible_imbalance'
  | 'three_day_advisory'
  | 'urgent_start_by'
  | 'confirmed_not_started';

export interface BalanceWarning {
  type: BalanceWarningType;
  courseId: string;
  assignmentId: string | null;
  daysWithoutActivity: number;
  text: string;
}

export const WARNING_LABEL: Record<BalanceWarningType, string> = {
  possible_imbalance: 'Possible course imbalance',
  three_day_advisory: 'Three-day advisory',
  urgent_start_by: 'Urgent start-by warning',
  confirmed_not_started: 'Confirmed not started'
};

export async function fetchWarnings(): Promise<{ warnings: BalanceWarning[] }> {
  const response = await fetch('/api/warnings', {
    credentials: 'same-origin',
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Could not load warnings (HTTP ${response.status}).`);
  return await response.json() as { warnings: BalanceWarning[] };
}
