/** Shapes returned by the workforce API. See backend/docs/api.md. */
import type { Tone } from "~/components/ui";

export interface Geofence {
  enabled: boolean;
  lat?: number;
  lng?: number;
  radiusM: number;
}

export interface Outlet {
  id: string;
  name: string;
  code: string;
  address: string;
  state: string;
  geofence: Geofence;
  allowedIps: string[];
}

export type EmploymentType = "full_time" | "part_time" | "casual";
export type ShiftTime = "morning" | "midday" | "evening";

export interface AvailabilityWindow {
  /** 0 = Monday */
  day: number;
  start: string;
  end: string;
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  employeeId?: string;
  position: string;
  skills: string[];
  employmentType: EmploymentType | null;
  baseRate: number | null;
  outlet: string | null;
  minWeeklyHours: number | null;
  maxWeeklyHours: number | null;
  availability: AvailabilityWindow[];
  minor: boolean;
}

export type ShiftType = "standard" | "on_call";

export interface Shift {
  id: string;
  employee: string | null;
  outlet: string;
  date: string;
  start: string;
  end: string;
  position: string;
  type: ShiftType;
  notes?: string;
  breakMinutes: number;
  paidHours: number;
  /** Manager view only: new / changed since publishing / published. */
  status?: "new" | "changed" | "published";
  /** Open-shift marketplace only. */
  matchesSkills?: boolean;
}

export type ShiftInput = Partial<Pick<Shift, "employee" | "outlet" | "date" | "start" | "end" | "position" | "type" | "notes">>;

export interface RosterIssue {
  code: string;
  severity: "error" | "warning";
  employee: string;
  shiftIds: string[];
  date: string;
  message: string;
}

export interface Period {
  from: string;
  to: string;
  days: number;
}

export interface RosterSummary {
  shiftCount: number;
  openShifts: number;
  hours: number;
  wageCost: number;
  overCap: number;
  errors: number;
  warnings: number;
  unpublishedChanges: number;
  status: "empty" | "draft" | "published";
  lastPublishedAt: string | null;
}

export interface RosterResponse {
  period: Period;
  employees: Employee[];
  shifts: Shift[];
  issues: RosterIssue[];
  summary: RosterSummary;
}

export interface RosterTemplate {
  id: string;
  name: string;
  days: number;
  shiftCount: number;
  createdAt: string;
}

export type RequestType = "swap" | "release" | "claim";
export type RequestStatus = "pending" | "approved" | "declined" | "cancelled";

export interface ShiftRequest {
  id: string;
  type: RequestType;
  status: RequestStatus;
  note: string;
  decisionNote: string;
  createdAt: string;
  decidedAt?: string;
  requester: { id: string; name: string };
  target: { id: string; name: string } | null;
  shift: Shift | null;
}

export type EntryStatus = "open" | "submitted" | "approved" | "queried" | "processed";
export type HourCategory = "ordinary" | "evening" | "saturday" | "sunday" | "publicHoliday" | "overtime1" | "overtime2";

export interface ClockEvent {
  at: string;
  time: string;
  method: "gps" | "ip" | "none";
  distanceM?: number;
  insideFence: boolean;
}

export interface TimeEntry {
  id: string;
  employee: { id: string; name?: string; employeeId?: string };
  outlet: { id: string; name?: string; code?: string };
  date: string;
  shift: { id: string; date: string; start: string; end: string } | null;
  clockIn: ClockEvent;
  clockOut: ClockEvent | null;
  onBreak: boolean;
  breakMinutes: number | null;
  status: EntryStatus;
  flags: string[];
  /** No flags that need individual review. */
  clean: boolean;
  hours: Record<HourCategory, number> | null;
  paidHours: number;
  rosteredHours: number | null;
  varianceHours: number | null;
  startVarianceMinutes: number | null;
  estimatedPay: number | null;
  note: string;
  managerNote: string;
}

export interface WeekLoad {
  from: string;
  to: string;
  workedHours: number;
  remainingHours: number;
  projectedHours: number;
  capHours: number;
  alert: string | null;
}

export interface TimesheetSummary {
  pending: number;
  approved: number;
  onTheClock: number;
  paidHours: number;
  overtimeHours: number;
  varianceHours: number;
  hours: Record<HourCategory, number>;
  geofenceAlerts: number;
  overtimeAlerts: Array<WeekLoad & { employee: { id: string; name: string } }>;
}

export interface GeoAlert {
  id: string;
  kind: "clock_in_blocked" | "clock_in_outside" | "clock_out_outside";
  date: string;
  at: string;
  employee: { id: string; name: string } | null;
  outlet: { id: string; name: string } | null;
  distanceM?: number;
  accuracyM?: number;
  reason: string;
}

export interface AttendanceRow {
  employee: { id: string; name: string };
  outlet?: string;
  shift: string;
  start: string;
  status: string;
  tone: Tone;
}

export interface DashboardData {
  today: string;
  period: Period;
  roster: RosterSummary;
  timesheets: TimesheetSummary;
  coverage: Array<{ outlet: { id: string; name: string; code: string }; rosteredHours: number; openHours: number }>;
  attendance: AttendanceRow[];
  pendingRequests: number;
  /** Daily wage cost across the current pay period (actual to yesterday, planned from today). */
  wageCost: { from: string; to: string; days: Array<{ date: string; cost: number; planned: boolean }>; total: number; budget: number };
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface ClockStatus {
  entry: TimeEntry | null;
  shift: { id: string; date: string; start: string; end: string; position: string; canClockIn: boolean } | null;
  outlet: { id: string; name: string; geofence: Geofence; requiresLocation: boolean } | null;
  clockInOpensAt: string | null;
  week: WeekLoad;
}

export interface Profile {
  firstName: string;
  lastName: string;
  employeeId?: string;
  position: string;
  outlet: string | null;
  employmentType: EmploymentType | null;
  phone: string;
  address: string;
  emergencyContact: { name: string; phone: string; relationship: string };
  availability: AvailabilityWindow[];
  preferences: { outlets: string[]; times: ShiftTime[]; notes: string };
}

export interface Colleague {
  id: string;
  name: string;
  position: string;
}
