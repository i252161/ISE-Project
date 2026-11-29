// Planning Core public interface (agent.md §3, §4.4, DL-44, DL-55)

/**
 * Restricted read-only interface for Notification Scheduler (agent.md §4.4, DL-44).
 * Unused in D4 because Notification Scheduler is deferred.
 */
export const readOnly = {} as const;

// Foundation placeholder recalculation (DL-55, data-model.md §3). S-07 and S-10 call it;
// S-03 replaces the body of recalculate.ts with the real R1-B calculation.
export { recalculateStudentPlan } from './recalculate';

// Assignment list and detail, read-only (E-05).
export * as assignments from './assignments/index';

// --- Slice exports (one line per slice, DL-55) ---
export * as availability from './availability/index';
// [S-02] Course rating exports
export { listCourses, saveCourseRating, validateCourseRatingBody } from './ratings/service';
export type { RatedCourse, SaveCourseRatingResult } from './ratings/service';
// [S-03] Start-by date calculation exports
export { computeStudentPlan, updateAssignmentEffort } from './start-by/service';
export type { AssignmentPlanningResult, PlanningState, StudentPlanResult } from './start-by/r1b';
// [S-04] Allocation & shortage exports
export { getAssignmentAllocation, saveAssignmentAllocation, validateAllocationBody } from './allocation/service';
export type { AssignmentAllocation, SaveAllocationResult } from './allocation/service';
// [S-07] Remaining hours exports
export { submitRemainingHours, validateRemainingHoursBody } from './remaining-hours/service';
export type { RemainingHoursReport, SubmitRemainingHoursResult } from './remaining-hours/service';
// [S-08] Assignment status exports
export { setAssignmentStatus, validateStatusBody } from './status/index';
export type { AssignmentStatusResult, AssignmentStatusServiceResult, AssignmentStatusValue } from './status/index';
// [S-09] Course-balance & start-by warning exports
export { calculateBalanceWarnings, activityWithinDays, calendarDayDistance, daysWithoutActivity } from './balance-warnings/rules';
export { getBalanceWarnings, toKarachiDay } from './balance-warnings/service';
export type { BalanceWarning, BalanceWarningType, WarningAssignmentInput } from './balance-warnings/rules';
// [S-10] Manual deadline exports
export { setStudentDeadline, validateStudentDeadlineBody } from './manual-deadline/index';
export type { StudentDeadlineResult, StudentDeadlineServiceResult } from './manual-deadline/index';
// [S-14] Subtasks exports
export { createSubtask, deleteSubtask, listSubtasks, patchSubtask, validateTitle } from './subtasks/index';
export type { Subtask, SubtaskResult } from './subtasks/index';
// [S-15] Study timer exports
export { getStudyTimer, pauseStudyTimer, resumeStudyTimer, startStudyTimer, stopStudyTimer } from './study-timer/index';
export type { StudyTimerDetailSummary, StudyTimerResult, StudyTimerSession, StudyTimerSnapshot } from './study-timer/index';
// [S-16] Search, filter & sort exports
export { searchAssignments, validateSearchQuery, matchesFilters } from './search/index';
export type { AssignmentFilters, SearchAssignmentsResult } from './search/index';
// [S-19] Recurring weekly availability baseline exports
