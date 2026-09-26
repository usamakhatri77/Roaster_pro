/**
 * Business-rule validators shared by services. The frontend mirrors these in
 * `app/features/auth/validation.ts` — keep both in sync.
 */

export const PASSWORD_RULES = [
  { id: 'length', label: '12+ characters', test: (p) => p.length >= 12 },
  { id: 'number', label: 'A number', test: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'A symbol', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

export const isStrongPassword = (p = '') => PASSWORD_RULES.every((r) => r.test(p));

/** Australian tax file number (8 or 9 digits) with ATO checksum. */
export function isValidTfn(value = '') {
  const d = value.replace(/\s/g, '');
  if (!/^\d{8,9}$/.test(d)) return false;
  const w = d.length === 9 ? [1, 4, 3, 7, 5, 8, 6, 9, 10] : [10, 7, 8, 4, 6, 3, 5, 1];
  return d.split('').reduce((sum, c, i) => sum + Number(c) * w[i], 0) % 11 === 0;
}

/** Returns a 10-digit AU number ("0412345678") or null when invalid. */
export function normalizeAuPhone(value = '') {
  const n = value.replace(/[\s()-]/g, '').replace(/^\+61/, '0');
  return /^0[2-478]\d{8}$/.test(n) ? n : null;
}

/** "manager@harbourandco.com.au" → "ma•••••@harbourandco.com.au" */
export const maskEmail = (email = '') => email.replace(/^(.{2}).*(@.*)$/, '$1•••••$2');
