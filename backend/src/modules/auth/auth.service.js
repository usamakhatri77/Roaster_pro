import { User } from '../users/user.model.js';
import { Company } from '../companies/company.model.js';
import { consumeToken, findChallenge, issueToken, latestToken, tokenMatches } from '../tokens/token.service.js';
import { AUTH_POLICY as P, requiresMfa } from '../../config/auth.policy.js';
import { AppError } from '../../lib/errors.js';
import { compareSecret, createCipher, hashSecret } from '../../lib/crypto.js';
import { isStrongPassword, isValidTfn, maskEmail, normalizeAuPhone } from '../../lib/validators.js';

const MINUTE = 60_000;

/**
 * All authentication use-cases. Routes stay thin: they validate input, call one of these,
 * and start a session when the result contains a `user`.
 */
export function createAuthService(app) {
  const cipher = createCipher(app.config.ENCRYPTION_KEY);
  const link = (path, token) => `${app.config.APP_URL}${path}?token=${encodeURIComponent(token)}`;

  const onCooldown = (token) => token && Date.now() - token.createdAt.getTime() < P.resendCooldownSeconds * 1000;

  function assertNotLocked(user) {
    if (user.isLocked()) {
      const minutes = Math.ceil((user.lockUntil - Date.now()) / MINUTE);
      throw AppError.tooMany('ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
    }
  }

  async function sendVerification(user) {
    const { raw } = await issueToken(user._id, 'email_verify', { ttlMs: P.emailVerifyTtlHours * 60 * MINUTE });
    await app.mail.send('verifyEmail', {
      to: user.email,
      data: { name: user.firstName, url: link('/verify-email', raw), hours: P.emailVerifyTtlHours },
    });
  }

  async function startMfaChallenge(user, remember) {
    const { raw, doc } = await issueToken(user._id, 'mfa', {
      ttlMs: P.mfaCodeTtlMinutes * MINUTE,
      format: 'otp',
      meta: { remember },
    });
    await app.mail.send('mfaCode', { to: user.email, data: { name: user.firstName, code: raw, minutes: P.mfaCodeTtlMinutes } });
    return {
      mfaRequired: true,
      challengeId: String(doc._id),
      maskedEmail: maskEmail(user.email),
      resendAfter: P.resendCooldownSeconds,
    };
  }

  return {
    async register(input) {
      const fields = {};
      if (!isStrongPassword(input.password)) fields.password = 'Password does not meet the rules below.';
      if (!isValidTfn(input.tfn)) fields.tfn = 'This TFN is not valid. Check the digits.';
      const phone = normalizeAuPhone(input.phone);
      if (!phone) fields.phone = 'Enter a 10-digit Australian number.';
      if (Object.keys(fields).length) throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);

      if (await User.exists({ email: input.email })) {
        throw AppError.conflict('EMAIL_TAKEN', 'An account with this email already exists.', {
          email: 'An account with this email already exists.',
        });
      }

      const user = await User.create({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        passwordHash: await hashSecret(input.password),
        role: P.signupRole,
        address: input.address,
        phone,
        website: input.website || undefined,
        tfnEncrypted: cipher.encrypt(input.tfn.replace(/\s/g, '')),
        termsAcceptedAt: new Date(),
      });
      await sendVerification(user);
      return { email: user.email, resendAfter: P.resendCooldownSeconds };
    },

    async verifyEmail({ token }) {
      const doc = await consumeToken('email_verify', token);
      if (!doc) throw AppError.badRequest('TOKEN_INVALID', 'This confirmation link is invalid or has expired.');
      await User.updateOne({ _id: doc.user }, { emailVerifiedAt: new Date() });
    },

    /** Always succeeds so the response never reveals whether an email is registered. */
    async resendVerification({ email }) {
      const user = await User.findOne({ email });
      if (!user || user.emailVerifiedAt) return;
      if (onCooldown(await latestToken(user._id, 'email_verify'))) return;
      await sendVerification(user);
    },

    async login({ email, password, remember }) {
      const user = await User.findOne({ email }).select('+passwordHash +failedLoginAttempts +lockUntil');
      if (!user?.passwordHash || !user.isActive) {
        throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }
      assertNotLocked(user);

      if (!(await compareSecret(password, user.passwordHash))) {
        await user.registerFailedAttempt();
        assertNotLocked(user);
        throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }
      if (!user.emailVerifiedAt) {
        throw AppError.forbidden('EMAIL_NOT_VERIFIED', 'Confirm your email address before logging in.');
      }
      return requiresMfa(user) ? startMfaChallenge(user, remember) : { user, remember };
    },

    async verifyMfa({ challengeId, code }) {
      const challenge = await findChallenge(challengeId, 'mfa');
      if (!challenge) throw AppError.badRequest('CHALLENGE_EXPIRED', 'This login attempt has expired. Please log in again.');

      if (!tokenMatches(challenge, code)) {
        challenge.attempts += 1;
        const left = P.mfaMaxAttempts - challenge.attempts;
        if (left <= 0) {
          await challenge.deleteOne();
          throw AppError.tooMany('CHALLENGE_EXPIRED', 'Too many incorrect codes. Please log in again.');
        }
        await challenge.save();
        const message = `That code is not valid. ${left} attempt${left === 1 ? '' : 's'} left.`;
        throw AppError.badRequest('MFA_INVALID', message, { code: message });
      }

      await challenge.deleteOne();
      const user = await User.findById(challenge.user);
      if (!user?.isActive) throw AppError.unauthorized('INVALID_CREDENTIALS', 'This account is no longer active.');
      return { user, remember: Boolean(challenge.meta?.remember) };
    },

    async resendMfa({ challengeId }) {
      const challenge = await findChallenge(challengeId, 'mfa');
      if (!challenge) throw AppError.badRequest('CHALLENGE_EXPIRED', 'This login attempt has expired. Please log in again.');
      if (onCooldown(challenge)) throw AppError.tooMany('RESEND_COOLDOWN', 'Please wait a moment before requesting another code.');
      const user = await User.findById(challenge.user);
      return startMfaChallenge(user, Boolean(challenge.meta?.remember));
    },

    async employeeLogin({ company: slug, employeeId, pin, remember }) {
      const company = await Company.findOne({ slug, isActive: true });
      if (!company) {
        const message = "We couldn't find a company with that identifier. Check with your manager.";
        throw AppError.notFound('COMPANY_NOT_FOUND', message, { company: message });
      }
      const user = await User.findOne({ company: company._id, employeeId }).select('+pinHash +failedLoginAttempts +lockUntil');
      const wrong = () => AppError.unauthorized('INVALID_CREDENTIALS', 'Employee ID or PIN is incorrect.', { pin: 'Employee ID or PIN is incorrect.' });
      if (!user?.pinHash || !user.isActive) throw wrong();
      assertNotLocked(user);

      if (!(await compareSecret(pin, user.pinHash))) {
        await user.registerFailedAttempt();
        assertNotLocked(user);
        throw wrong();
      }
      // A second factor for employees who turned MFA on (codes go to their email).
      return requiresMfa(user) && user.email ? startMfaChallenge(user, remember) : { user, remember };
    },

    async findCompany(slug) {
      const company = await Company.findOne({ slug, isActive: true });
      if (!company) throw AppError.notFound('COMPANY_NOT_FOUND', "We couldn't find a company with that identifier.");
      return company;
    },

    /** Always succeeds so the response never reveals whether an email is registered. */
    async forgotPassword({ email }) {
      const user = await User.findOne({ email, isActive: true });
      if (!user) return;
      if (onCooldown(await latestToken(user._id, 'password_reset'))) return;
      const { raw } = await issueToken(user._id, 'password_reset', { ttlMs: P.passwordResetTtlMinutes * MINUTE });
      await app.mail.send('resetPassword', {
        to: user.email,
        data: { name: user.firstName, url: link('/reset-password', raw), minutes: P.passwordResetTtlMinutes },
      });
    },

    async resetPassword({ token, password }) {
      if (!isStrongPassword(password)) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Please fix the highlighted fields.', {
          password: 'Password does not meet the rules below.',
        });
      }
      const doc = await consumeToken('password_reset', token);
      if (!doc) throw AppError.badRequest('TOKEN_INVALID', 'This reset link is invalid or has expired.');

      const user = await User.findById(doc.user);
      user.passwordHash = await hashSecret(password);
      user.tokenVersion += 1; // signs out every existing session
      user.lockUntil = undefined;
      user.failedLoginAttempts = 0;
      user.emailVerifiedAt ??= new Date(); // opening the link proves they own the inbox
      await user.save();
      await app.mail.send('passwordChanged', { to: user.email, data: { name: user.firstName } });
    },
  };
}
