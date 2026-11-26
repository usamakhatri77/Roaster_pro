import { ACCESS } from '../../config/access.policy.js';
import { AppError } from '../../lib/errors.js';
import { createCipher, hashSecret, randomOtp } from '../../lib/crypto.js';
import { isValidAccountNumber, isValidTfn, normalizeAuPhone, normalizeBsb } from '../../lib/validators.js';
import { todayIn } from '../../lib/time.js';
import { User } from '../users/user.model.js';
import { assertOutlet, findEmployee, presentEmployee, timeZoneOf } from './employee.service.js';

const invalid = (fields) => AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
const dateOnly = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const round1 = (n) => Math.round((n ?? 0) * 10) / 10;

/** "EMP-1145" → 1145. */
const idNumber = (employeeId = '') => Number(employeeId.replace(/\D/g, '')) || 0;

async function assertEmailFree(email, exceptId) {
  if (email && (await User.exists({ email, ...(exceptId && { _id: { $ne: exceptId } }) }))) {
    throw invalid({ email: 'Someone already uses that email.' });
  }
}

/** The next free employee number in the company, e.g. EMP-1146. */
async function nextEmployeeId(company) {
  const ids = await User.find({ company, employeeId: { $type: 'string' } }, 'employeeId').lean();
  return `EMP-${Math.max(1000, ...ids.map((u) => idNumber(u.employeeId))) + 1}`;
}

/**
 * Team directory, personal details and pay details (Modules 11–12). Bank and tax details are only
 * returned to ACCESS.managePayDetails, and then masked; the account number and TFN never leave
 * the API in full.
 */
export function createTeamService(app) {
  const cipher = createCipher(app.config.ENCRYPTION_KEY);
  const canSeePay = (user) => ACCESS.managePayDetails.includes(user.role);

  /** Full HR profile. Loads secret fields so it can mask them. */
  async function profile(user, id) {
    const e = await User.findOne({ _id: id, company: user.company._id, role: 'employee' }).select('+tfnEncrypted');
    if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
    return present(user, e);
  }

  /** Bank, super and tax with secrets masked: last 4 of the account, last 3 of the TFN. */
  function payDetailsOf(e) {
    let tfnLast3 = null;
    if (e.tfnEncrypted) {
      try {
        tfnLast3 = cipher.decrypt(e.tfnEncrypted).slice(-3);
      } catch {
        tfnLast3 = '???';
      }
    }
    return {
      bankAccount: e.bankAccount?.last4 ? { accountName: e.bankAccount.accountName ?? '', bsb: e.bankAccount.bsb ?? '', last4: e.bankAccount.last4 } : null,
      superFund: e.superFund?.name ? { name: e.superFund.name, usi: e.superFund.usi ?? '', memberNumber: e.superFund.memberNumber ?? '' } : null,
      tfnLast3,
      taxFreeThreshold: e.taxFreeThreshold ?? true,
      hasHecsHelp: e.hasHecsHelp ?? false,
    };
  }

  function present(user, e) {
    const base = presentEmployee(e, timeZoneOf(user));
    return {
      ...base,
      isActive: e.isActive,
      email: e.email ?? '',
      phone: e.phone ?? '',
      address: e.address ?? '',
      dateOfBirth: dateOnly(e.dateOfBirth),
      startDate: e.startDate ?? null,
      lastLoginAt: e.lastLoginAt ?? null,
      emergencyContact: { name: e.emergencyContact?.name ?? '', phone: e.emergencyContact?.phone ?? '', relationship: e.emergencyContact?.relationship ?? '' },
      workRights: { status: e.workRights?.status ?? 'pending', note: e.workRights?.note ?? '', verifiedAt: e.workRights?.verifiedAt ?? null },
      leaveBalances: { annual: round1(e.leaveBalances?.annual), personal: round1(e.leaveBalances?.personal), longService: round1(e.leaveBalances?.longService) },
      // Null when the viewer may not see pay details.
      payDetails: canSeePay(user) ? payDetailsOf(e) : null,
    };
  }

  /** Validates + applies bank / super / TFN input to a user document (shared with the portal). */
  function applyPayDetails(e, { bankAccount, superFund, tfn, taxFreeThreshold, hasHecsHelp }) {
    const fields = {};
    if (bankAccount) {
      const bsb = normalizeBsb(bankAccount.bsb);
      const number = bankAccount.accountNumber.replace(/\s/g, '');
      if (!bsb) fields['bankAccount.bsb'] = 'Enter a 6-digit BSB.';
      if (!isValidAccountNumber(number)) fields['bankAccount.accountNumber'] = 'Account numbers are 5–9 digits.';
      if (!fields['bankAccount.bsb'] && !fields['bankAccount.accountNumber']) {
        e.bankAccount = { accountName: bankAccount.accountName, bsb, accountNumberEncrypted: cipher.encrypt(number), last4: number.slice(-4) };
      }
    }
    if (tfn !== undefined) {
      if (!isValidTfn(tfn)) fields.tfn = 'This TFN is not valid. Check the digits.';
      else e.tfnEncrypted = cipher.encrypt(tfn.replace(/\s/g, ''));
    }
    if (superFund) e.superFund = superFund;
    if (taxFreeThreshold !== undefined) e.taxFreeThreshold = taxFreeThreshold;
    if (hasHecsHelp !== undefined) e.hasHecsHelp = hasHecsHelp;
    if (Object.keys(fields).length) throw invalid(fields);
  }

  function applyPersonal(e, input) {
    const { phone, emergencyContact, workRights, ...rest } = input;
    const fields = {};
    if (phone !== undefined && phone !== '' && !normalizeAuPhone(phone)) fields.phone = 'Enter a 10-digit Australian number.';
    if (emergencyContact?.phone && !normalizeAuPhone(emergencyContact.phone)) fields['emergencyContact.phone'] = 'Enter a 10-digit Australian number.';
    if (Object.keys(fields).length) throw invalid(fields);
    Object.assign(e, rest);
    // The unique email index only covers strings, so "no email" must be unset rather than "".
    if (rest.email === '') e.email = undefined;
    if (rest.dateOfBirth !== undefined) e.dateOfBirth = rest.dateOfBirth ? new Date(`${rest.dateOfBirth}T00:00:00Z`) : undefined;
    if (phone !== undefined) e.phone = phone ? normalizeAuPhone(phone) : '';
    if (emergencyContact) e.emergencyContact = { ...emergencyContact, phone: emergencyContact.phone ? normalizeAuPhone(emergencyContact.phone) : '' };
    if (workRights) {
      const verified = workRights.status === 'verified';
      e.workRights = { status: workRights.status, note: workRights.note ?? e.workRights?.note ?? '', verifiedAt: verified ? (e.workRights?.verifiedAt ?? new Date()) : null };
    }
  }

  return {
    profile,
    applyPayDetails,

    /** An employee's own pay details (portal). */
    async ownPayDetails(id) {
      return payDetailsOf(await User.findById(id).select('+tfnEncrypted'));
    },

    async list(user, { includeInactive = false } = {}) {
      const docs = await User.find({ company: user.company._id, role: 'employee', ...(includeInactive ? {} : { isActive: true }) })
        .select('+tfnEncrypted')
        .sort({ firstName: 1, lastName: 1 });
      return docs.map((e) => present(user, e));
    },

    /**
     * Adds an employee and returns their login: the next free employee number and a random PIN
     * shown once. `startDate` defaults to today.
     */
    async create(user, input) {
      const company = user.company._id;
      await assertOutlet(company, input.outlet);
      await assertEmailFree(input.email);
      const pin = randomOtp(6);
      const employeeId = await nextEmployeeId(company);
      const e = new User({
        company,
        role: 'employee',
        employeeId,
        pinHash: await hashSecret(pin),
        firstName: input.firstName,
        lastName: input.lastName,
        outlet: input.outlet,
        position: input.position,
        employmentType: input.employmentType,
        baseRate: input.baseRate,
        startDate: input.startDate ?? todayIn(timeZoneOf(user)),
      });
      const { firstName, lastName, outlet, position, employmentType, baseRate, startDate, ...personal } = input;
      applyPersonal(e, personal);
      await e.save();
      return { employee: present(user, e), login: { company: user.company.slug, employeeId, pin } };
    },

    async updateDetails(user, id, input) {
      const e = await findEmployee(user.company._id, id);
      if (input.outlet) await assertOutlet(user.company._id, input.outlet);
      await assertEmailFree(input.email, e._id);
      applyPersonal(e, input);
      await e.save();
      return profile(user, id);
    },

    async updatePayDetails(user, id, input) {
      const e = await User.findOne({ _id: id, company: user.company._id, role: 'employee', isActive: true });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
      applyPayDetails(e, input);
      await e.save();
      return profile(user, id);
    },

    /** A new random PIN, shown once. Unlocks the account and signs out old sessions. */
    async resetPin(user, id) {
      const e = await findEmployee(user.company._id, id);
      const pin = randomOtp(6);
      e.pinHash = await hashSecret(pin);
      e.lockUntil = undefined;
      e.failedLoginAttempts = 0;
      e.tokenVersion += 1;
      await e.save();
      return { login: { company: user.company.slug, employeeId: e.employeeId, pin } };
    },

    async setActive(user, id, isActive) {
      const e = await User.findOne({ _id: id, company: user.company._id, role: 'employee' });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
      e.isActive = isActive;
      if (!isActive) e.tokenVersion += 1;
      await e.save();
      return profile(user, id);
    },
  };
}
