/**
 * Every tunable HR rule (Modules 11–13): leave types, onboarding checklist and performance
 * reviews. Services read from here — change behaviour here, not in code.
 */
export const HR_POLICY = {
  leave: {
    /**
     * `balance` — which accrued balance it draws from (null = no balance, e.g. unpaid).
     * `paid` — whether the pay run pays it. `loading` — annual leave loading applies.
     */
    types: {
      annual: { label: 'Annual leave', balance: 'annual', paid: true, loading: true },
      personal: { label: "Personal / carer's leave", balance: 'personal', paid: true },
      longService: { label: 'Long service leave', balance: 'longService', paid: true },
      compassionate: { label: 'Compassionate leave', balance: null, paid: true },
      unpaid: { label: 'Unpaid leave', balance: null, paid: false },
    },
    /** Paid hours a full day of leave counts as (when the employee has no rostered shift that day). */
    hoursPerDay: 7.6,
    /** A balance under this many hours shows as "low" to HR. */
    lowBalanceHours: 8,
    /** Public holidays shown on the leave screen. */
    holidayWindowDays: 90,
  },

  onboarding: {
    /**
     * The checklist every new hire gets. `due` is days relative to the start date (negative = before).
     * `auto` tasks tick themselves when the data exists (see onboarding.service.js); the rest are
     * ticked by HR.
     */
    tasks: [
      { key: 'offer', title: 'Signed offer letter returned', owner: 'HR', group: 'HR', due: -11 },
      { key: 'tfn', title: 'TFN declaration submitted', owner: 'New hire', group: 'Payroll', due: -9, auto: 'tfn' },
      { key: 'super', title: 'Superannuation choice form', owner: 'New hire', group: 'Payroll', due: -9, auto: 'super' },
      { key: 'bank', title: 'Bank account details captured', owner: 'New hire', group: 'Payroll', due: -7, auto: 'bank' },
      { key: 'workRights', title: 'Work rights / visa verification', owner: 'HR', group: 'Compliance', due: -6, auto: 'workRights' },
      { key: 'foodSafety', title: 'Food safety certificate uploaded', owner: 'New hire', group: 'Compliance', due: -4 },
      { key: 'portal', title: 'Portal account activated', owner: 'New hire', group: 'IT', due: -3, auto: 'portal' },
      { key: 'roster', title: 'First-week roster created', owner: 'Outlet Manager', group: 'Rostering', due: -2, auto: 'roster' },
    ],
    /** Probation review reminder, in months after the start date. */
    probationMonths: 3,
  },

  appraisals: {
    /** KPI weights must add up to 1. Scores are 1–5. */
    kpis: [
      { key: 'quality', label: 'Service quality & customer feedback', weight: 0.35 },
      { key: 'teamwork', label: 'Teamwork & leadership', weight: 0.2 },
      { key: 'compliance', label: 'Compliance & food safety', weight: 0.25 },
      { key: 'growth', label: 'Development goals', weight: 0.2 },
    ],
    /** Highest band first: the first whose `min` the weighted score reaches applies. */
    bands: [
      { min: 4.5, label: 'Exceeds expectations', tone: 'success', bonusMultiplier: 1.15 },
      { min: 3.5, label: 'On track', tone: 'brand', bonusMultiplier: 1.05 },
      { min: 2.5, label: 'Meets some expectations', tone: 'warning', bonusMultiplier: 1 },
      { min: 0, label: 'Below expectations', tone: 'danger', bonusMultiplier: 1 },
    ],
    /**
     * A bonus multiplier above 1 pays (multiplier − 1) × ordinary earnings as a one-off
     * "Performance bonus" line in the next pay run after the review is signed.
     */
    bonusOnOrdinaryEarnings: true,
    /** Default length of a performance improvement plan. */
    pipWeeks: 8,
  },
};
