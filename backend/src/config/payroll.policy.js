/**
 * Every tunable payroll rule (Modules 05–10): pay periods, tax withholding, super, leave
 * accrual, ABA bank files and Single Touch Payroll. The pure engines in
 * `modules/payroll/pay.engine.js`, `aba.js` and `stp.js` read from here.
 *
 * These are demo values based on published ATO / Fair Work figures for 2025–26. They are not
 * tax advice: check them against the current ATO tables and your award before paying anyone.
 */
export const PAYROLL_POLICY = {
  /** Every company pays fortnightly. Periods start on a Monday (`company.payroll.periodStart`). */
  periodDays: 14,
  /** Days after the period ends that wages land in bank accounts. */
  payDayOffset: 4,
  /** The Australian financial year starts on 1 July — used for year-to-date totals. */
  financialYearStartMonth: 7,

  tax: {
    /**
     * ATO Schedule 1 — "Statement of formulas for calculating amounts to be withheld"
     * (weekly coefficients, from 1 July 2024). Withholding = a × x − b, where x is weekly earnings
     * rounded down to whole dollars plus 99 cents. Fortnightly = weekly on half the earnings × 2.
     * `[upTo, a, b]` — the first row whose `upTo` is above x applies.
     */
    scale2: [
      [361, 0, 0],
      [500, 0.16, 57.8462],
      [625, 0.2117, 83.7923],
      [721, 0.189, 69.675],
      [865, 0.2227, 93.9712],
      [1282, 0.3227, 180.4789],
      [2596, 0.32, 171.7],
      [3653, 0.39, 353.4308],
      [Infinity, 0.47, 645.7385],
    ],
    /** Scale 1: the employee has not claimed the tax-free threshold. */
    scale1: [
      [150, 0.16, 0.16],
      [371, 0.2117, 6.2615],
      [515, 0.189, -2.1776],
      [932, 0.3227, 66.7638],
      [1957, 0.32, 64.1915],
      [3111, 0.39, 201.2938],
      [Infinity, 0.47, 450.1785],
    ],
    /** No TFN provided: withhold at the top marginal rate plus Medicare. */
    noTfnRate: 0.47,
  },

  /** Superannuation guarantee on ordinary time earnings (overtime is excluded). */
  superRate: 0.12,

  leave: {
    /** Hours accrued per ordinary hour worked. Casuals accrue nothing (their rate includes a loading). */
    accrualPerHour: {
      annual: 4 / 52, // 4 weeks a year
      personal: 2 / 52, // 10 days a year
      longService: 0.0167, // ≈ 8.67 weeks after 10 years (NSW)
    },
    /** Employment types that accrue paid leave. */
    accruingTypes: ['full_time', 'part_time'],
    /** Annual leave loading on top of the base rate. */
    annualLoading: 0.175,
  },

  aba: {
    /** Transaction code for a payroll credit ("53 — Pay"). */
    creditCode: '53',
    /** Transaction code for the balancing debit from the company account. */
    debitCode: '13',
    /** Description on the header record (12 characters max). */
    description: 'WAGES',
  },

  hecsHelp: {
    /**
     * ATO HELP repayment income thresholds and rates (2024–25).
     * `[annualThreshold, repaymentRate]` — the first row whose threshold exceeds annualised income applies.
     */
    rates: [
      [54435, 0],
      [62850, 0.01],
      [66620, 0.02],
      [70618, 0.025],
      [74855, 0.03],
      [79346, 0.035],
      [84107, 0.04],
      [89154, 0.045],
      [94503, 0.05],
      [100174, 0.055],
      [106185, 0.06],
      [112556, 0.065],
      [119309, 0.07],
      [126467, 0.075],
      [134056, 0.08],
      [142100, 0.085],
      [150626, 0.09],
      [159663, 0.095],
      [Infinity, 0.10],
    ],
  },

  stp: {
    /**
     * `simulate`: build the STP Phase 2 pay event and record a local receipt — nothing leaves the
     * building. Lodging for real needs an ATO-approved sending service provider (SSP); connect one
     * in `modules/payroll/stp.js` and change this to `lodge`.
     */
    mode: 'simulate',
  },
};
