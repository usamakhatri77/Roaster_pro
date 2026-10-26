/**
 * Demo helpers are shown in development and when the build sets VITE_DEMO_MODE=true (the public
 * demo deployment). Never enable this for a real workplace: it lets people pretend to be at an outlet.
 */
export const DEMO_MODE = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true";
