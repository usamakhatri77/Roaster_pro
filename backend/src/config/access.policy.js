/**
 * Who may do what. Routes use these groups with `app.access(...)`; the frontend mirrors them in
 * `app/features/workforce/permissions.ts` — keep both in sync.
 */
export const ACCESS = {
  // --- Workforce (Modules 01–04) ---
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
  /** Receive notifications about requests, leave and geofence alerts. */
  notifiedManagers: ['admin', 'manager'],

  // --- Team & HR ---
  /** See the team directory and employee profiles. */
  viewTeam: ['admin', 'manager', 'hr', 'payroll'],
  /** Add employees, edit personal details, reset PINs, deactivate, run onboarding. */
  manageTeam: ['admin', 'hr'],
  /** See and edit bank, super and tax details (masked when read). */
  managePayDetails: ['admin', 'hr', 'payroll'],
  /** Approve or decline leave. */
  manageLeave: ['admin', 'manager', 'hr'],
  /** Run performance reviews. */
  manageAppraisals: ['admin', 'hr'],
  /** Receive notifications about leave requests and onboarding. */
  notifiedHr: ['admin', 'hr'],

  // --- Payroll & reporting ---
  /** Calculate, approve and disburse pay runs; see payslips. */
  runPayroll: ['admin', 'payroll'],
  /** Workforce cost reports. */
  viewReports: ['admin', 'hr', 'payroll'],

  /** Approve bank account change requests. */
  approveBankChanges: ['admin', 'hr', 'payroll'],

  // --- Workplace ---
  /** Workplace details, payroll bank account, staff accounts. */
  manageCompany: ['admin'],
};

/** Staff roles an admin can invite (employees are added through the team screen instead). */
export const STAFF_ROLES = ['admin', 'manager', 'hr', 'payroll'];
