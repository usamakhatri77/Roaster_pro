/** Product identity used across the UI. Change it here to re-brand the app. */
export const BRAND = {
  name: "RosterPro",
  /** Material Symbols icon shown in the logo tile until a real logo exists. */
  icon: "calendar_month",
  tagline: "Rosters, hours and payroll in one place.",
} as const;

export const pageTitle = (title?: string) => (title ? `${title} · ${BRAND.name}` : BRAND.name);
