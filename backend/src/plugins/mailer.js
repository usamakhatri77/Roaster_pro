import fp from 'fastify-plugin';
import fastifyMailer from 'fastify-mailer';
import { templates } from '../modules/mail/templates/index.js';

/**
 * Registers `fastify-mailer` (Nodemailer) and adds `app.mail.send(template, { to, data })`.
 *
 * Transport, in priority order:
 *   1. `opts.transport` — tests pass a capturing transport here.
 *   2. SMTP, when SMTP_HOST is set.
 *   3. Nodemailer's JSON transport — nothing is sent; the email is written to the log (dev).
 */
export default fp(
  async function mailer(app, opts) {
    const { config } = app;
    const smtp = Boolean(config.SMTP_HOST);

    const transport =
      opts.transport ??
      (smtp
        ? {
            host: config.SMTP_HOST,
            port: config.SMTP_PORT,
            secure: config.SMTP_SECURE,
            auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
          }
        : { jsonTransport: true });

    await app.register(fastifyMailer, { defaults: { from: config.MAIL_FROM }, transport });

    app.decorate('mail', {
      async send(name, { to, data = {} }) {
        const template = templates[name];
        if (!template) throw new Error(`Unknown email template "${name}"`);
        const info = await app.mailer.sendMail({ to, ...template(data) });
        if (!smtp && !opts.transport) {
          app.log.info({ to, template: name, preview: template(data).text }, 'email (not sent — SMTP_HOST is empty)');
        }
        return info;
      },
    });
  },
  { name: 'mail', dependencies: ['@fastify/env'] },
);
