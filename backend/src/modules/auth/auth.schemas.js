/**
 * JSON Schemas for request bodies. Fastify validates (and trims unknown keys) before the
 * handler runs; failures come back as `400 VALIDATION_ERROR` with a `fields` map.
 * Business rules (password strength, TFN checksum) live in the service.
 */
import { body, str } from '../../lib/schema.js';

const email = { type: 'string', format: 'email', maxLength: 254, transform: ['trim', 'toLowerCase'] };
const token = str(512);
const remember = { type: 'boolean', default: false };

export const registerSchema = body(
  {
    firstName: str(80),
    lastName: str(80),
    email,
    password: str(128),
    address: str(300, { minLength: 6 }),
    phone: str(30),
    tfn: str(20),
    website: { type: 'string', maxLength: 300 },
    agree: { const: true },
  },
  ['firstName', 'lastName', 'email', 'password', 'address', 'phone', 'tfn', 'agree'],
);

export const loginSchema = body({ email, password: str(128), remember }, ['email', 'password']);

export const employeeLoginSchema = body(
  {
    company: str(64, { transform: ['trim', 'toLowerCase'] }),
    employeeId: str(32, { transform: ['trim', 'toUpperCase'] }),
    pin: { type: 'string', pattern: '^\\d{6}$' },
    remember,
  },
  ['company', 'employeeId', 'pin'],
);

export const mfaVerifySchema = body({ challengeId: str(64), code: { type: 'string', pattern: '^\\d{6}$' } });
export const mfaResendSchema = body({ challengeId: str(64) });
export const emailOnlySchema = body({ email });
export const tokenSchema = body({ token });
export const resetPasswordSchema = body({ token, password: str(128) });

export const companyParamsSchema = {
  params: { type: 'object', properties: { slug: str(64, { transform: ['trim', 'toLowerCase'] }) }, required: ['slug'] },
};
