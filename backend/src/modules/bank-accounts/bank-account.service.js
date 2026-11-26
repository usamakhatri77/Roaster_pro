import { AppError } from '../../lib/errors.js';
import { createCipher } from '../../lib/crypto.js';
import { isValidAccountNumber, normalizeBsb } from '../../lib/validators.js';
import { User } from '../users/user.model.js';
import { BankChangeRequest } from './bank-change.model.js';
import { BankAudit } from './bank-audit.model.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function presentAccount(a, index) {
  return {
    index,
    accountName: a.accountName ?? '',
    bsb: a.bsb ?? '',
    last4: a.last4 ?? '',
    splitType: a.splitType ?? 'remainder',
    splitValue: a.splitValue ?? 100,
    isPrimary: a.isPrimary ?? false,
  };
}

function presentRequest(r) {
  return {
    id: String(r._id),
    employee: r.employee?._id ? { id: String(r.employee._id), name: `${r.employee.firstName} ${r.employee.lastName}` } : { id: String(r.employee), name: '' },
    requestedBy: r.requestedBy?._id ? { id: String(r.requestedBy._id), name: `${r.requestedBy.firstName} ${r.requestedBy.lastName}` } : { id: String(r.requestedBy), name: '' },
    type: r.type,
    proposed: r.proposed ? { accountName: r.proposed.accountName, bsb: r.proposed.bsb, last4: r.proposed.last4, splitType: r.proposed.splitType, splitValue: r.proposed.splitValue } : null,
    existingAccountIndex: r.existingAccountIndex ?? null,
    status: r.status,
    reviewedBy: r.reviewedBy ? String(r.reviewedBy) : null,
    reviewedAt: r.reviewedAt ?? null,
    reviewNote: r.reviewNote ?? '',
    createdAt: r.createdAt,
  };
}

/** Bank account management: split payments, change requests, approvals and audit. */
export function createBankAccountService(app) {
  const cipher = createCipher(app.config.ENCRYPTION_KEY);

  return {
    /** List an employee's bank accounts (masked). Falls back to legacy `bankAccount`. */
    async listAccounts(user, employeeId) {
      const e = await User.findOne({ _id: employeeId, company: user.company._id });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
      if (e.bankAccounts?.length) {
        return e.bankAccounts.map((a, i) => presentAccount(a, i));
      }
      if (e.bankAccount?.last4) {
        return [presentAccount({ ...e.bankAccount.toObject?.() ?? e.bankAccount, splitType: 'remainder', splitValue: 100, isPrimary: true }, 0)];
      }
      return [];
    },

    /** Create a pending bank change request. */
    async requestChange(user, employeeId, { type, proposed, existingAccountIndex }) {
      const e = await User.findOne({ _id: employeeId, company: user.company._id });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');

      let encProposed;
      if (proposed && type !== 'remove') {
        const bsb = normalizeBsb(proposed.bsb);
        const number = proposed.accountNumber?.replace(/\s/g, '');
        const fields = {};
        if (!bsb) fields.bsb = 'Enter a 6-digit BSB.';
        if (!isValidAccountNumber(number)) fields.accountNumber = 'Account numbers are 5–9 digits.';
        if (Object.keys(fields).length) throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
        encProposed = {
          accountName: proposed.accountName ?? '',
          bsb,
          accountNumberEncrypted: cipher.encrypt(number),
          last4: number.slice(-4),
          splitType: proposed.splitType ?? 'remainder',
          splitValue: proposed.splitValue ?? 100,
        };
      }

      const req = await BankChangeRequest.create({
        company: user.company._id,
        employee: employeeId,
        requestedBy: user._id,
        type,
        proposed: encProposed,
        existingAccountIndex,
      });
      return presentRequest(req);
    },

    /** Approve or reject a bank change request and apply changes. */
    async reviewChange(user, requestId, { approved, note }) {
      const req = await BankChangeRequest.findOne({ _id: requestId, company: user.company._id }).populate('employee', 'firstName lastName');
      if (!req) throw AppError.notFound('REQUEST_NOT_FOUND', 'Bank change request not found.');
      if (req.status !== 'pending') throw AppError.conflict('ALREADY_REVIEWED', 'This request has already been reviewed.');

      req.status = approved ? 'approved' : 'rejected';
      req.reviewedBy = user._id;
      req.reviewedAt = new Date();
      req.reviewNote = note ?? '';
      await req.save();

      await BankAudit.create({
        company: user.company._id,
        employee: req.employee._id ?? req.employee,
        action: approved ? 'approve' : 'reject',
        performedBy: user._id,
        details: req.proposed ? { bsb: req.proposed.bsb, last4: req.proposed.last4, accountName: req.proposed.accountName, splitType: req.proposed.splitType, splitValue: req.proposed.splitValue } : {},
        changeRequestId: req._id,
      });

      if (approved) {
        const e = await User.findById(req.employee._id ?? req.employee).select('+bankAccounts.accountNumberEncrypted');
        if (!e.bankAccounts?.length && e.bankAccount?.last4) {
          e.bankAccounts = [{ ...e.bankAccount.toObject?.() ?? e.bankAccount, splitType: 'remainder', splitValue: 100, isPrimary: true }];
        }
        if (!e.bankAccounts) e.bankAccounts = [];

        if (req.type === 'add') {
          // If adding a new 'remainder' account, change existing remainder to percentage.
          if (req.proposed.splitType === 'remainder') {
            for (const a of e.bankAccounts) {
              if (a.splitType === 'remainder') { a.splitType = 'percentage'; a.splitValue = 50; }
            }
          }
          e.bankAccounts.push({
            accountName: req.proposed.accountName,
            bsb: req.proposed.bsb,
            accountNumberEncrypted: req.proposed.accountNumberEncrypted,
            last4: req.proposed.last4,
            splitType: req.proposed.splitType ?? 'remainder',
            splitValue: req.proposed.splitValue ?? 100,
            isPrimary: e.bankAccounts.length === 0,
          });
        } else if (req.type === 'update' && req.existingAccountIndex != null && e.bankAccounts[req.existingAccountIndex]) {
          const a = e.bankAccounts[req.existingAccountIndex];
          if (req.proposed.accountName) a.accountName = req.proposed.accountName;
          if (req.proposed.bsb) a.bsb = req.proposed.bsb;
          if (req.proposed.accountNumberEncrypted) { a.accountNumberEncrypted = req.proposed.accountNumberEncrypted; a.last4 = req.proposed.last4; }
          if (req.proposed.splitType) a.splitType = req.proposed.splitType;
          if (req.proposed.splitValue != null) a.splitValue = req.proposed.splitValue;
        } else if (req.type === 'remove' && req.existingAccountIndex != null) {
          e.bankAccounts.splice(req.existingAccountIndex, 1);
          if (e.bankAccounts.length === 1) { e.bankAccounts[0].splitType = 'remainder'; e.bankAccounts[0].splitValue = 100; e.bankAccounts[0].isPrimary = true; }
        }

        // Keep legacy `bankAccount` in sync with the primary.
        const primary = e.bankAccounts.find((a) => a.isPrimary) ?? e.bankAccounts[0];
        if (primary) {
          e.bankAccount = { accountName: primary.accountName, bsb: primary.bsb, accountNumberEncrypted: primary.accountNumberEncrypted, last4: primary.last4 };
        } else {
          e.bankAccount = undefined;
        }
        await e.save();
      }
      return presentRequest(req);
    },

    /** Pending change requests for the company. */
    async pendingRequests(user) {
      const reqs = await BankChangeRequest.find({ company: user.company._id, status: 'pending' })
        .populate('employee', 'firstName lastName')
        .populate('requestedBy', 'firstName lastName')
        .sort({ createdAt: -1 });
      return reqs.map(presentRequest);
    },

    /** Bank change audit history for one employee. */
    async auditHistory(user, employeeId) {
      const entries = await BankAudit.find({ company: user.company._id, employee: employeeId })
        .populate('performedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .limit(50);
      return entries.map((e) => ({
        id: String(e._id),
        action: e.action,
        performedBy: e.performedBy ? `${e.performedBy.firstName} ${e.performedBy.lastName}` : '',
        details: e.details ?? {},
        createdAt: e.createdAt,
      }));
    },

    /** Calculate how much goes to each account for a net pay amount. */
    splitPayments(bankAccounts, netAmount) {
      if (!bankAccounts?.length) return [];
      if (bankAccounts.length === 1) return [{ ...presentAccount(bankAccounts[0], 0), amount: netAmount }];

      let remaining = netAmount;
      const splits = [];
      // Process fixed amounts first, then percentages, then remainder.
      const ordered = [...bankAccounts.map((a, i) => ({ ...a.toObject?.() ?? a, _index: i }))]
        .sort((a, b) => {
          const order = { fixed: 0, percentage: 1, remainder: 2 };
          return (order[a.splitType] ?? 2) - (order[b.splitType] ?? 2);
        });

      for (const a of ordered) {
        let amount;
        if (a.splitType === 'fixed') {
          amount = round2(Math.min(a.splitValue, remaining));
        } else if (a.splitType === 'percentage') {
          amount = round2(netAmount * (a.splitValue / 100));
          amount = Math.min(amount, remaining);
        } else {
          amount = round2(remaining);
        }
        remaining = round2(remaining - amount);
        splits.push({ ...presentAccount(a, a._index), amount });
      }
      return splits;
    },
  };
}
