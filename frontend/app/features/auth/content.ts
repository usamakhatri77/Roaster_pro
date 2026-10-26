import { BRAND } from "~/config/brand";

/** Marketing copy for the left-hand panel of the auth screens. Edit copy here, not in components. */
export const HERO = {
  signIn: {
    title: BRAND.tagline,
    description: "Award-compliant scheduling across five outlets, with STP Phase 2 reporting straight to the ATO.",
    stats: [
      { value: "5", label: "Outlets live" },
      { value: "99.9%", label: "Uptime SLA" },
      { value: "STP 2", label: "ATO compliant" },
    ],
  },
  signUp: {
    title: `Set up your ${BRAND.name} account.`,
    description: "Two short steps. Your tax file number is encrypted and only used for STP payroll reporting to the ATO.",
    features: [
      { icon: "lock", label: "256-bit encryption at rest" },
      { icon: "verified_user", label: "Data hosted in Australia" },
    ],
  },
  recovery: {
    title: "Get back into your account.",
    description: "We'll email you a secure link. It works once and expires after an hour.",
    features: [
      { icon: "mark_email_read", label: "Single-use reset links" },
      { icon: "devices", label: "Other sessions are signed out" },
    ],
  },
} as const;
