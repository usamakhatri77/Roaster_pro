import type { Position } from "~/hooks/useGeolocation";
import { API_BASE, api } from "~/lib/api";
import type {
  AppNotification,
  AttendanceRow,
  AvailabilityWindow,
  ClockStatus,
  Colleague,
  DashboardData,
  Employee,
  GeoAlert,
  Outlet,
  Profile,
  RequestType,
  RosterResponse,
  RosterTemplate,
  Shift,
  ShiftInput,
  ShiftRequest,
  TimeEntry,
  TimesheetSummary,
  EntryStatus,
} from "./types";

type Ok = { ok: true };
const qs = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== "").map(([k, v]) => [k, String(v)])).toString();


/** Manager / HR / payroll endpoints. */
export const workforceApi = {
  dashboard: () => api.get<DashboardData>("/dashboard"),

  outlets: () => api.get<{ outlets: Outlet[] }>("/outlets"),
  createOutlet: (body: { name: string; code?: string; address?: string; state?: string }) => api.post<{ outlet: Outlet }>("/outlets", body),
  deleteOutlet: (id: string) => api.delete<Ok>(`/outlets/${id}`),
  updateOutlet: (id: string, body: Partial<Pick<Outlet, "name" | "code" | "address" | "geofence" | "allowedIps">>) => api.patch<{ outlet: Outlet }>(`/outlets/${id}`, body),

  employees: () => api.get<{ employees: Employee[] }>("/employees"),
  updateEmployee: (id: string, body: Partial<Pick<Employee, "outlet" | "position" | "skills" | "employmentType" | "baseRate" | "minWeeklyHours" | "maxWeeklyHours">>) =>
    api.patch<{ employee: Employee }>(`/employees/${id}`, body),

  roster: (from: string, days: number) => api.get<RosterResponse>(`/rosters?${qs({ from, days })}`),
  publish: (from: string, days: number) => api.post<{ published: number; notified: number }>("/rosters/publish", { from, days }),
  autoSchedule: (from: string, days: number) => api.post<{ assigned: number; unfilled: number }>("/rosters/auto-schedule", { from, days }),
  createShift: (body: ShiftInput) => api.post<{ shift: Shift }>("/rosters/shifts", body),
  updateShift: (id: string, body: ShiftInput) => api.patch<{ shift: Shift }>(`/rosters/shifts/${id}`, body),
  deleteShift: (id: string) => api.delete<Ok>(`/rosters/shifts/${id}`),

  templates: () => api.get<{ templates: RosterTemplate[] }>("/rosters/templates"),
  saveTemplate: (body: { name: string; from: string; days: number }) => api.post<{ template: RosterTemplate }>("/rosters/templates", body),
  applyTemplate: (id: string, from: string) => api.post<{ created: number }>(`/rosters/templates/${id}/apply`, { from }),
  deleteTemplate: (id: string) => api.delete<Ok>(`/rosters/templates/${id}`),

  requests: (status: "pending" | "all" = "pending") => api.get<{ requests: ShiftRequest[] }>(`/rosters/requests?${qs({ status })}`),
  decideRequest: (id: string, approve: boolean, note?: string) => api.post<{ request: ShiftRequest }>(`/rosters/requests/${id}/decide`, { approve, note }),

  timesheets: (params: { from: string; to: string; status?: EntryStatus; outlet?: string }) => api.get<{ entries: TimeEntry[] }>(`/timesheets?${qs(params)}`),
  timesheetSummary: (from: string, to: string) => api.get<TimesheetSummary>(`/timesheets/summary?${qs({ from, to })}`),
  attendance: () => api.get<{ attendance: AttendanceRow[] }>("/timesheets/attendance"),
  geofenceAlerts: (from: string, to: string) => api.get<{ alerts: GeoAlert[] }>(`/timesheets/geofence-alerts?${qs({ from, to })}`),
  approve: (body: { ids: string[] } | { from: string; to: string; cleanOnly: boolean }) => api.post<{ approved: number }>("/timesheets/approve", body),
  query: (id: string, note: string) => api.post<{ entry: TimeEntry }>(`/timesheets/${id}/query`, { note }),
  process: (ids: string[]) => api.post<{ processed: number }>("/timesheets/process", { ids }),
  exportUrl: (from: string, to: string) => `${API_BASE}/timesheets/export.csv?${qs({ from, to })}`,
};

/** Every logged-in user. */
export const notificationsApi = {
  list: () => api.get<{ notifications: AppNotification[]; unread: number }>("/notifications"),
  markRead: (ids?: string[]) => api.post<Ok>("/notifications/read", ids ? { ids } : {}),
};

/** Employee self-service (/api/me). */
export const portalApi = {
  roster: (from: string, to: string) => api.get<{ shifts: Shift[] }>(`/me/roster?${qs({ from, to })}`),
  openShifts: () => api.get<{ shifts: Shift[] }>("/me/open-shifts"),
  colleagues: () => api.get<{ colleagues: Colleague[] }>("/me/colleagues"),
  requests: () => api.get<{ requests: ShiftRequest[] }>("/me/requests"),
  createRequest: (body: { type: RequestType; shift: string; target?: string; note?: string }) => api.post<{ request: ShiftRequest }>("/me/requests", body),
  cancelRequest: (id: string) => api.delete<Ok>(`/me/requests/${id}`),

  clock: () => api.get<ClockStatus>("/me/clock"),
  clockIn: (position: Position | null) => api.post<{ entry: TimeEntry; location: string }>("/me/clock/in", { position }),
  clockOut: (position: Position | null, note?: string) => api.post<{ entry: TimeEntry; location: string }>("/me/clock/out", { position, note }),
  startBreak: () => api.post<{ entry: TimeEntry }>("/me/clock/break/start"),
  endBreak: () => api.post<{ entry: TimeEntry }>("/me/clock/break/end"),
  timesheets: (from: string, to: string) => api.get<{ entries: TimeEntry[]; totals: { paidHours: number } }>(`/me/timesheets?${qs({ from, to })}`),

  profile: () => api.get<{ profile: Profile }>("/me/profile"),
  updateProfile: (body: Partial<Pick<Profile, "phone" | "address" | "emergencyContact">>) => api.patch<{ profile: Profile }>("/me/profile", body),
  updateAvailability: (body: { availability: AvailabilityWindow[]; preferences: Profile["preferences"] }) => api.put<{ profile: Profile }>("/me/availability", body),
};
