import { Pool } from 'pg';
import { createAssignmentReads } from './assignments';
import { runMigrations } from './migrate';
import { createRatingsQueries } from './ratings/queries'; // [S-02] Course ratings
import { createSessions } from './sessions';
import { createAvailability } from './availability';
import { createSubtaskQueries } from './subtasks';
import { createBalanceWarningQueries } from './balance-warnings/queries';

let pool: Pool | null = null;

export function getPool(connectionString?: string): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString:
        connectionString ??
        process.env.DATABASE_URL ??
        'postgresql://postgres:postgres@127.0.0.1:5432/postgres'
    });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

/**
 * Restricted session-management interface for API Layer (agent.md §4.3, DL-44).
 * Implemented in sessions.ts (E-02).
 */
export const sessions = createSessions(() => getPool());

// [DL-66] Password-account persistence used only by Credential Handling.
import { createPasswordAccountQueries } from './password-accounts/queries';
export const passwordAccounts = createPasswordAccountQueries(() => getPool());

// [S-02] Course rating exports
export const ratings = createRatingsQueries(() => getPool());
export type { CourseRecord, CourseRatingRecord } from './ratings/queries';

// --- S-01 availability data access (DL-55 marked line) ---
export const availability = createAvailability(() => getPool());

// [S-14] Subtask data access (DL-55 marked line)
export const subtaskQueries = createSubtaskQueries(() => getPool());

// [S-09] Balance warning data access (DL-55 marked line)
export const balanceWarningQueries = createBalanceWarningQueries(() => getPool());

// [S-03] Start-by date & manual effort queries
export { startByQueries } from './start-by/queries';
export type {
  AssignmentEffortSnapshot,
  AssignmentInputRow,
  AvailabilityInputRow,
  PlanningTx,
  StudentPlanningInputs
} from './start-by/queries';

// [S-04] Allocation override queries
export { allocationQueries } from './allocation/queries';
export type { AllocationOverrideRecord } from './allocation/queries';

// [S-07] Remaining hours report queries
export { remainingHoursQueries } from './remaining-hours/queries';
export type { RemainingHoursReportRow, InsertRemainingHoursTxResult } from './remaining-hours/queries';

/**
 * Read-only assignment queries for Planning Core (E-05). Not for the API Layer (agent.md §4.3).
 */
export const assignmentReads = createAssignmentReads(() => getPool());

export type { AssignmentRecord } from './assignments';
export { runMigrations };

// [S-15] Study timer queries (E-01 foundation had no S-15 DAL slot).
import { createStudyTimerQueries } from './study-timer/queries';
export const studyTimerQueries = createStudyTimerQueries(() => getPool());
export type { TimerSessionRecord, TimerState } from './study-timer/queries';

// [S-10] Student-entered deadline queries (E-01 had no S-10 Data Access Layer slot).
import { createManualDeadlineQueries } from './manual-deadline/queries';
export const manualDeadlineQueries = createManualDeadlineQueries(() => getPool());
export type { ManualDeadlineCurrent, ManualDeadlineUpdateResult } from './manual-deadline/queries';

// [S-08] Assignment status queries (E-01 had no S-08 Data Access Layer slot).
import { createStatusQueries } from './status/queries';
export const statusQueries = createStatusQueries(() => getPool());
export type { AssignmentStatus, StatusCurrent, StatusUpdateResult } from './status/queries';
