/**
 * Composable form validation.
 *
 *   const validate = createValidator<Values>({
 *     email: [required("Enter your email."), isEmail()],
 *     password: [required(), strongPassword()],
 *   });
 *   validate(values) // → { email?: string, password?: string }
 *
 * A rule returns an error message, or undefined when the value is fine.
 * The first failing rule per field wins. Business rules mirror the API
 * (backend/src/lib/validators.js) — keep both in sync.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rules are reusable across any form shape
export type Rule = (value: any, values: any) => string | undefined;
export type Schema<T> = { [K in keyof T]?: Rule[] };
export type Errors<T> = Partial<Record<keyof T, string>>;

export function createValidator<T>(schema: Schema<T>) {
  return (values: T): Errors<T> => {
    const errors: Errors<T> = {};
    for (const key of Object.keys(schema) as (keyof T)[]) {
      for (const rule of schema[key] ?? []) {
        const message = rule(values[key], values);
        if (message) {
          errors[key] = message;
          break;
        }
      }
    }
    return errors;
  };
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const required =
  (message = "This field is required."): Rule =>
  (v) =>
    (typeof v === "string" ? text(v) : v) ? undefined : message;

export const matches =
  (pattern: RegExp, message: string): Rule =>
  (v) =>
    !text(v) || pattern.test(text(v)) ? undefined : message;

export const isEmail = (message = "Enter a valid email address.") => matches(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, message);

export const isUrl = (message = "Enter a valid web address.") => matches(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i, message);

export const sameAs =
  <T>(key: keyof T, message: string): Rule =>
  (v, values: T) =>
    v === values[key] ? undefined : message;

// ---- Business rules (mirrored on the API) ----

export const PASSWORD_RULES = [
  { label: "12+ characters", test: (p: string) => p.length >= 12 },
  { label: "A number", test: (p: string) => /\d/.test(p) },
  { label: "A symbol", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export const strongPassword =
  (message = "Password does not meet the rules below."): Rule =>
  (v) =>
    PASSWORD_RULES.every((r) => r.test(String(v ?? ""))) ? undefined : message;

/** Australian tax file number: 8 or 9 digits with the ATO checksum. */
export function isValidTfn(value: string) {
  const d = value.replace(/\s/g, "");
  if (!/^\d{8,9}$/.test(d)) return false;
  const w = d.length === 9 ? [1, 4, 3, 7, 5, 8, 6, 9, 10] : [10, 7, 8, 4, 6, 3, 5, 1];
  return d.split("").reduce((sum, c, i) => sum + Number(c) * w[i], 0) % 11 === 0;
}

export const tfn =
  (message = "This TFN is not valid. Check the digits."): Rule =>
  (v) =>
    isValidTfn(String(v ?? "")) ? undefined : message;

export const auPhone =
  (message = "Enter a 10-digit Australian number."): Rule =>
  (v) =>
    /^0[2-478]\d{8}$/.test(String(v ?? "").replace(/[\s()-]/g, "").replace(/^\+61/, "0")) ? undefined : message;
