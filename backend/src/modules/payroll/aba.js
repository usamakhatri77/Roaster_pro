import { PAYROLL_POLICY } from '../../config/payroll.policy.js';

/**
 * ABA ("Cemtex" / Direct Entry) bank file — the format every Australian bank accepts for bulk
 * salary payments. Fixed-width 120-character records, CRLF line endings:
 *
 *   0  descriptive record   who is paying, which bank, processing date
 *   1  detail record        one per payee (credit, code 53) + one balancing debit from the payer
 *   7  file total record    net / credit / debit totals and the detail-record count
 *
 * Pure: give it the payer's account and the payments, get the file back.
 */

const A = PAYROLL_POLICY.aba;

/** Upper-cases and keeps only characters banks accept in ABA text fields. */
const clean = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9 &'(),\-./]/g, ' ');
const left = (s, n) => clean(s).slice(0, n).padEnd(n, ' ');
const right = (s, n, pad = ' ') => String(s).slice(-n).padStart(n, pad);
const cents = (n, width = 10) => right(Math.round(n), width, '0');
const bsbOf = (bsb) => {
  const d = String(bsb ?? '').replace(/\D/g, '');
  return d.length === 6 ? `${d.slice(0, 3)}-${d.slice(3)}` : null;
};
/** 'YYYY-MM-DD' → 'DDMMYY'. */
const ddmmyy = (date) => `${date.slice(8, 10)}${date.slice(5, 7)}${date.slice(2, 4)}`;

/**
 * Checks the payer and payees have what the bank needs. Returns human-readable problems
 * (empty = OK) so the screen can list exactly what to fix.
 */
export function abaProblems(payer, payments) {
  const problems = [];
  if (!bsbOf(payer.bsb) || !/^\d{5,9}$/.test(payer.accountNumber ?? '')) problems.push('Add the workplace bank account (BSB and account number) in Settings.');
  if (!/^[A-Z]{3}$/.test(payer.bankCode ?? '')) problems.push('Add the three-letter bank code (e.g. CBA) in Settings.');
  if (!/^\d{6}$/.test(payer.apcaId ?? '')) problems.push('Add the six-digit APCA user ID from your bank in Settings.');
  if (!payer.accountName) problems.push('Add the bank account name in Settings.');
  for (const p of payments) {
    if (!bsbOf(p.bsb) || !/^\d{5,9}$/.test(p.accountNumber ?? '')) problems.push(`${p.name} has no bank account on file.`);
  }
  return problems;
}

/**
 * @param {object} payer       { accountName, bsb, accountNumber, bankCode, apcaId }
 * @param {Array<{ name, bsb, accountNumber, amount, reference }>} payments   amount in dollars
 * @param {object} opts        { processDate 'YYYY-MM-DD', description? }
 * @returns {{ content: string, records: number, totalCents: number }}
 */
export function generateAba(payer, payments, { processDate, description = A.description }) {
  const problems = abaProblems(payer, payments);
  if (problems.length) throw new Error(problems.join(' '));

  const payerBsb = bsbOf(payer.bsb);
  const remitter = left(payer.accountName, 16);
  const detail = (code, bsb, account, amountCents, title, reference) =>
    ['1', bsb, right(account, 9), ' ', code, cents(amountCents), left(title, 32), left(reference, 18), payerBsb, right(payer.accountNumber, 9), remitter, '00000000'].join('');

  const credits = payments.filter((p) => p.amount > 0).map((p) => ({ ...p, cents: Math.round(p.amount * 100) }));
  const totalCents = credits.reduce((s, p) => s + p.cents, 0);

  const lines = [
    ['0', ' '.repeat(17), '01', left(payer.bankCode, 3), ' '.repeat(7), left(payer.accountName, 26), right(payer.apcaId, 6, '0'), left(description, 12), ddmmyy(processDate), ' '.repeat(40)].join(''),
    ...credits.map((p) => detail(A.creditCode, bsbOf(p.bsb), p.accountNumber, p.cents, p.name, p.reference)),
    // Balancing debit: takes the total out of the payer's account, so the file nets to zero.
    detail(A.debitCode, payerBsb, payer.accountNumber, totalCents, payer.accountName, `${description} ${ddmmyy(processDate)}`),
  ];
  const detailCount = credits.length + 1;
  lines.push(['7', '999-999', ' '.repeat(12), cents(0), cents(totalCents), cents(totalCents), ' '.repeat(24), right(detailCount, 6, '0'), ' '.repeat(40)].join(''));

  for (const l of lines) if (l.length !== 120) throw new Error(`ABA record is ${l.length} characters, expected 120.`);
  return { content: `${lines.join('\r\n')}\r\n`, records: credits.length, totalCents };
}
