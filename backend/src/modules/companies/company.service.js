import { STAFF_ROLES } from '../../config/access.policy.js';
import { WORKFORCE_POLICY } from '../../config/workforce.policy.js';
import { AppError } from '../../lib/errors.js';
import { createCipher } from '../../lib/crypto.js';
import { mondayOf, todayIn } from '../../lib/time.js';
import { issueToken } from '../tokens/token.service.js';
import { Outlet } from '../outlets/outlet.model.js';
import { User } from '../users/user.model.js';
import { Company, presentCompanySettings } from './company.model.js';

const ROLE_NAMES = { admin: 'Admin', manager: 'Outlet Manager', hr: 'HR Admin', payroll: 'Payroll Officer' };
const INVITE_HOURS = 72;

const presentStaff = (u) => ({
  id: String(u._id),
  name: `${u.firstName} ${u.lastName}`,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  role: u.role,
  isActive: u.isActive,
  // Invited people have no password until they open the invite link.
  status: !u.isActive ? 'inactive' : u.lastLoginAt ? 'active' : 'invited',
  lastLoginAt: u.lastLoginAt ?? null,
});

const slugTaken = () => AppError.conflict('SLUG_TAKEN', 'That identifier is taken. Try another.', { slug: 'That identifier is taken. Try another.' });

/** Workplace setup, settings and staff accounts. */
export function createCompanyService(app) {
  const cipher = createCipher(app.config.ENCRYPTION_KEY);
  const link = (path, token) => `${app.config.APP_URL}${path}?token=${encodeURIComponent(token)}`;

  async function assertLastAdminStays(company, user, next) {
    if (user.role !== 'admin' || (next.role === 'admin' && next.isActive !== false)) return;
    const admins = await User.countDocuments({ company, role: 'admin', isActive: true });
    if (admins <= 1) throw AppError.badRequest('LAST_ADMIN', 'Your workplace needs at least one active admin.');
  }

  return {
    /**
     * First-run setup for a business manager who signed up: creates the workplace and its first
     * outlet, and makes them its admin.
     */
    async setup(user, input) {
      if (user.company) throw AppError.conflict('ALREADY_SET_UP', 'Your account already belongs to a workplace.');
      if (!STAFF_ROLES.includes(user.role)) throw AppError.forbidden('FORBIDDEN', "You don't have access to this.");
      if (await Company.exists({ slug: input.slug })) throw slugTaken();

      const timeZone = input.timeZone ?? WORKFORCE_POLICY.defaultTimeZone;
      let company;
      try {
        company = await Company.create({
          name: input.name,
          slug: input.slug,
          timeZone,
          abn: input.abn ?? '',
          meta: input.outlet.state ? `${input.outlet.name} · ${input.outlet.state}` : input.outlet.name,
          payroll: { periodStart: mondayOf(todayIn(timeZone)) },
        });
      } catch (err) {
        if (err.code === 11000) throw slugTaken();
        throw err;
      }
      await Outlet.create({ company: company._id, name: input.outlet.name, address: input.outlet.address ?? '', state: input.outlet.state || 'NSW', geofence: { enabled: false } });
      user.company = company._id;
      user.role = 'admin';
      await user.save();
      await user.populate('company');
      return { user, company: presentCompanySettings(company) };
    },

    async slugAvailable(slug) {
      return !(await Company.exists({ slug }));
    },

    async settings(user) {
      const company = await Company.findById(user.company._id).select('+payroll.bank.accountNumberEncrypted');
      let decrypted = company.payroll?.bank?.accountNumber || '';
      if (company.payroll?.bank?.accountNumberEncrypted) {
        try { decrypted = cipher.decrypt(company.payroll.bank.accountNumberEncrypted); } catch { /* use plaintext fallback */ }
      }
      return presentCompanySettings(company, { decryptedAccountNumber: decrypted });
    },

    async updateSettings(user, input) {
      const company = await Company.findById(user.company._id).select('+payroll.bank.accountNumberEncrypted');
      const { payroll, ...rest } = input;
      Object.assign(company, rest);
      if (payroll?.periodStart !== undefined) company.payroll.periodStart = mondayOf(payroll.periodStart);
      if (payroll?.bank) {
        const { accountNumber, ...bankRest } = payroll.bank;
        Object.assign(company.payroll.bank, bankRest);
        if (accountNumber !== undefined) {
          company.payroll.bank.accountNumber = accountNumber;
          if (accountNumber) {
            company.payroll.bank.accountNumberEncrypted = cipher.encrypt(accountNumber);
            company.payroll.bank.last4 = accountNumber.slice(-4);
          }
        }
      }
      await company.save();
      return presentCompanySettings(company, { decryptedAccountNumber: payroll?.bank?.accountNumber || company.payroll?.bank?.accountNumber || '' });
    },

    // --- Staff accounts (managers, HR, payroll, admins) ---
    async listStaff(user) {
      const staff = await User.find({ company: user.company._id, role: { $in: STAFF_ROLES } }).sort({ isActive: -1, firstName: 1 });
      return staff.map(presentStaff);
    },

    /** Creates the account and emails a link to choose a password (a password-reset token). */
    async inviteStaff(user, { firstName, lastName, email, role }) {
      if (await User.exists({ email })) {
        throw AppError.conflict('EMAIL_TAKEN', 'Someone already uses that email.', { email: 'Someone already uses that email.' });
      }
      const invited = await User.create({ firstName, lastName, email, role, company: user.company._id });
      const { raw } = await issueToken(invited._id, 'password_reset', { ttlMs: INVITE_HOURS * 3_600_000 });
      await app.mail.send('staffInvite', {
        to: email,
        data: { name: firstName, inviter: `${user.firstName} ${user.lastName}`, company: user.company.name, role: ROLE_NAMES[role], url: link('/reset-password', raw), hours: INVITE_HOURS },
      });
      return presentStaff(invited);
    },

    async updateStaff(user, id, input) {
      const target = await User.findOne({ _id: id, company: user.company._id, role: { $in: STAFF_ROLES } });
      if (!target) throw AppError.notFound('STAFF_NOT_FOUND', 'That staff member was not found.');
      await assertLastAdminStays(user.company._id, target, { role: input.role ?? target.role, isActive: input.isActive ?? target.isActive });
      Object.assign(target, input);
      // Deactivating signs them out everywhere.
      if (input.isActive === false) target.tokenVersion += 1;
      await target.save();
      return presentStaff(target);
    },
  };
}

export { ROLE_NAMES };
