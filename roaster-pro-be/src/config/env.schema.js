/**
 * Every environment variable the API reads, validated at boot by @fastify/env.
 * Values end up on `app.config`. Add new settings here — nowhere else.
 */
export const envSchema = {
  type: 'object',
  required: ['MONGODB_URI', 'JWT_SECRET', 'ENCRYPTION_KEY'],
  properties: {
    NODE_ENV: { type: 'string', default: 'development' },
    HOST: { type: 'string', default: '0.0.0.0' },
    PORT: { type: 'integer', default: 4000 },
    LOG_LEVEL: { type: 'string', default: 'info' },
    // true behind a proxy (Vercel, nginx) so request.ip — and rate limiting — use X-Forwarded-For.
    TRUST_PROXY: { type: 'boolean', default: false },

    MONGODB_URI: { type: 'string' },

    // Public URL of the frontend — used to build links inside emails.
    APP_URL: { type: 'string', default: 'http://localhost:5173' },
    // Comma-separated list of origins allowed to call the API with cookies.
    CORS_ORIGIN: { type: 'string', default: 'http://localhost:5173' },

    JWT_SECRET: { type: 'string', minLength: 32 },
    SESSION_COOKIE: { type: 'string', default: 'rp_session' },
    COOKIE_SECURE: { type: 'boolean', default: false },

    // 64 hex chars (32 bytes). Encrypts sensitive fields such as the TFN.
    ENCRYPTION_KEY: { type: 'string', pattern: '^[0-9a-fA-F]{64}$' },

    // Leave SMTP_HOST empty in development: emails are printed to the log instead.
    SMTP_HOST: { type: 'string', default: '' },
    SMTP_PORT: { type: 'integer', default: 587 },
    SMTP_SECURE: { type: 'boolean', default: false },
    SMTP_USER: { type: 'string', default: '' },
    SMTP_PASS: { type: 'string', default: '' },
    MAIL_FROM: { type: 'string', default: 'RosterPro <no-reply@rosterpro.local>' },

    RATE_LIMIT_ENABLED: { type: 'boolean', default: true },
  },
};
