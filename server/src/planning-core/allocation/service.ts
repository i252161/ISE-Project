import { allocationQueries, startByQueries, type AllocationOverrideRecord } from '../../data-access/index';
import type { PlanningTx } from '../../data-access/index';
import { calculateR1BPlan, type AssignmentPlanningResult, type StudentPlanResult } from '../start-by/r1b';

export type AllocationSuggestion = { text: string };
export interface AssignmentAllocation {
  assignmentId: string;
  today: string;
  applicableDeadline: string | null;
  suggested: AssignmentPlanningResult['suggested'];
  overrides: AllocationOverrideRecord[];
  days: Array<{ date: string; availableHours: number | null; suggestedHours: number; overrideHours: number | null; overrideVersion: number | null; overAllocated: boolean }>;
  overAllocatedDates: string[];
  state: AssignmentPlanningResult['state'];
  shortageHours: number;
  suggestions: AllocationSuggestion[];
}

function weekday(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year!, month! - 1, day!)));
}

function buildAllocation(studentId: string, assignmentId: string, inputs: NonNullable<Awaited<ReturnType<typeof startByQueries.getStudentPlanningInputs>>>): AssignmentAllocation | null {
  const assignment = inputs.assignments.find((item) => item.id === assignmentId);
  if (!assignment) return null;
  const plan = calculateR1BPlan({
    studentId,
    timeZone: inputs.timeZone,
    assignments: inputs.assignments,
    availability: inputs.availability,
    overrides: inputs.overrides
  });
  const planning = plan.assignments.find((item) => item.assignmentId === assignmentId)!;
  const overrides: AllocationOverrideRecord[] = [];
  const totals = new Map<string, number>();
  for (const item of inputs.overrides) totals.set(item.date, (totals.get(item.date) ?? 0) + item.hours);
  const availability = new Map(inputs.availability.map((row) => [row.studyDate, row.hours]));
  const overAllocatedDates: string[] = [];
  for (const [date, total] of totals) {
    if (total > (availability.get(date) ?? 0) && inputs.overrides.some((item) => item.assignmentId === assignmentId && item.date === date)) {
      overAllocatedDates.push(date);
    }
  }
  return {
    assignmentId,
    today: plan.today,
    applicableDeadline: planning.applicableDeadline,
    suggested: planning.suggested,
    overrides,
    days: [],
    overAllocatedDates,
    state: planning.state,
    shortageHours: planning.shortageHours,
    suggestions: planning.shortageHours > 0
      ? [
          { text: `Add ${planning.shortageHours} h of availability between ${weekday(plan.today)} and ${planning.applicableDeadline ? weekday(new Date(Date.parse(`${planning.applicableDeadline}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)) : weekday(plan.today)}` },
          { text: `Review the effort entered for ${assignment.title}` }
        ]
      : []
  };
}

export async function getAssignmentAllocation(studentId: string, assignmentId: string): Promise<AssignmentAllocation | null> {
  const inputs = await startByQueries.getStudentPlanningInputs(studentId);
  if (!inputs) return null;
  const view = buildAllocation(studentId, assignmentId, inputs);
  if (!view) return null;
  const stored = await allocationQueries.getAssignmentOverrides(studentId, assignmentId);
  view.overrides = stored ?? [];
  const planning = calculateR1BPlan({ studentId, timeZone: inputs.timeZone, assignments: inputs.assignments, availability: inputs.availability, overrides: inputs.overrides }).assignments.find((item) => item.assignmentId === assignmentId)!;
  const dates = new Set<string>([
    ...inputs.availability.filter((row) => row.studyDate >= view.today && (!planning.applicableDeadline || row.studyDate < planning.applicableDeadline)).map((row) => row.studyDate),
    ...view.overrides.filter((row) => row.date >= view.today).map((row) => row.date)
  ]);
  view.days = [...dates].sort().map((date) => {
    const override = view.overrides.find((row) => row.date === date);
    const suggestedHours = view.suggested.filter((row) => row.date === date).reduce((sum, row) => sum + row.hours, 0);
    const availableHours = inputs.availability.find((row) => row.studyDate === date)?.hours ?? null;
    return {
      date, availableHours, suggestedHours, overrideHours: override?.hours ?? null,
      overrideVersion: override?.version ?? null,
      overAllocated: view.overAllocatedDates.includes(date)
    };
  });
  return view;
}

export type AllocationValidationFailure = { code: 'VALIDATION_ERROR'; message: string; fieldErrors: Record<string, string> };
export type SaveAllocationResult =
  | { kind: 'validation_error'; error: AllocationValidationFailure }
  | { kind: 'not_found' }
  | { kind: 'version_conflict'; current: AllocationOverrideRecord }
  | { kind: 'over_capacity'; availableHours: number }
  | { kind: 'ok'; override: AllocationOverrideRecord; allocation: AssignmentAllocation };

export function validateAllocationBody(body: unknown):
  | { ok: true; hours: number; version: number | null }
  | { ok: false; error: AllocationValidationFailure } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'Request body must be a JSON object.', fieldErrors: { body: 'Expected hours and optional version.' } } };
  }
  const record = body as Record<string, unknown>;
  const hours = record.hours;
  const version = record.version;
  const errors: Record<string, string> = {};
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0.5 || hours > 200 || Math.abs(hours * 2 - Math.round(hours * 2)) > 1e-9) {
    errors.hours = 'Enter 0.5 to 200 hours in 0.5-hour steps.';
  }
  if (version !== undefined && (typeof version !== 'number' || !Number.isInteger(version) || version < 1)) {
    errors.version = 'Version must be a positive integer.';
  }
  if (Object.keys(errors).length) return { ok: false, error: { code: 'VALIDATION_ERROR', message: Object.values(errors)[0]!, fieldErrors: errors } };
  return { ok: true, hours: hours as number, version: (version as number | undefined) ?? null };
}

export async function saveAssignmentAllocation(params: {
  studentId: string; assignmentId: string; date: string; body: unknown;
  recalculate: (studentId: string, tx?: PlanningTx) => Promise<StudentPlanResult | null>;
}): Promise<SaveAllocationResult> {
  const dateParts = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(params.date);
  const parsedDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))) : null;
  if (!dateParts || !parsedDate || parsedDate.toISOString().slice(0, 10) !== params.date) {
    return { kind: 'validation_error', error: { code: 'VALIDATION_ERROR', message: 'Date must be a valid YYYY-MM-DD date.', fieldErrors: { date: 'Enter a valid date.' } } };
  }
  const validated = validateAllocationBody(params.body);
  if (!validated.ok) return { kind: 'validation_error', error: validated.error };
  const result = await allocationQueries.saveOverrideInTx({
    studentId: params.studentId, assignmentId: params.assignmentId, date: params.date,
    hours: validated.hours, expectedVersion: validated.version,
    recalculate: (tx) => params.recalculate(params.studentId, tx)
  });
  if (result.kind !== 'ok') return result;
  const allocation = await getAssignmentAllocation(params.studentId, params.assignmentId);
  if (!allocation) return { kind: 'not_found' };
  return { kind: 'ok', override: result.override, allocation };
}
