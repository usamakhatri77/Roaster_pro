import { Company } from '../src/modules/companies/company.model.js';
import { User } from '../src/modules/users/user.model.js';
import { hashSecret } from '../src/lib/crypto.js';

/** Upserts the demo workplace from the design. Needs an open mongoose connection. */
export async function seedDemo() {
  const company = await Company.findOneAndUpdate(
    { slug: 'harbourco' },
    { name: 'Harbour & Co.', meta: '5 outlets · Sydney' },
    { upsert: true, new: true },
  );

  const users = [
    {
      match: { email: 'manager@harbourandco.com.au' },
      set: { firstName: 'Priya', lastName: 'Nair', role: 'manager', company: company._id, emailVerifiedAt: new Date(), passwordHash: await hashSecret('RosterPro2026!') },
    },
    {
      match: { company: company._id, employeeId: 'EMP-1042' },
      set: { firstName: 'Aisha', lastName: 'Rahman', role: 'employee', pinHash: await hashSecret('246810') },
    },
  ];
  for (const { match, set } of users) {
    await User.findOneAndUpdate(match, { ...match, ...set, isActive: true, lockUntil: null, failedLoginAttempts: 0 }, { upsert: true });
  }
}

export const DEMO_SUMMARY = `Demo accounts:
  Staff     manager@harbourandco.com.au / RosterPro2026!  (MFA code is emailed — see the API log or Mailpit)
  Employee  company harbourco · EMP-1042 · PIN 246810`;
