/**
 * Who may do what in the workforce modules. Routes use these groups with `app.access(...)`;
 * the frontend mirrors them in `app/features/workforce/permissions.ts` — keep both in sync.
 */
export const ACCESS = {
  /** See rosters, timesheets, attendance and the dashboard. */
  viewWorkforce: ['admin', 'manager', 'hr', 'payroll'],
  /** Create, move and publish shifts; approve shift requests. */
  editRoster: ['admin', 'manager'],
  /** Approve or query timesheets. */
  approveTimesheets: ['admin', 'manager'],
  /** Lock approved timesheets for the pay run. */
  processTimesheets: ['admin', 'payroll'],
  /** Edit outlet addresses, geofences and trusted networks. */
  manageOutlets: ['admin', 'manager'],
  /** Edit an employee's rostering settings (home outlet, skills, hour limits, rate). */
  editEmployees: ['admin', 'manager', 'hr'],
  /** The employee self-service portal (/api/me). */
  selfService: ['employee'],
  /** Receive notifications about requests and geofence alerts. */
  notifiedManagers: ['admin', 'manager'],
};
