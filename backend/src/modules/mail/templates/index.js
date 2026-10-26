import { html, layout } from './layout.js';

/**
 * Template registry. Each template is `(data) => { subject, text, html }`.
 * To add an email: add a function here, then call `app.mail.send('yourName', { to, data })`.
 */
export const templates = {
  verifyEmail: ({ name, url, hours }) => ({
    subject: 'Confirm your RosterPro account',
    text: `Hi ${name},\n\nConfirm your email to activate your RosterPro account:\n${url}\n\nThis link expires in ${hours} hours.`,
    html: layout({
      preheader: 'Confirm your email to activate your account.',
      body: [
        html.heading('Confirm your email'),
        html.p(`Hi ${html.escape(name)}, thanks for setting up RosterPro. Confirm your email address to activate your account.`),
        html.button('Confirm email', url),
        html.muted(`This link expires in ${hours} hours. If you didn't create an account, you can ignore this email.`),
      ].join(''),
    }),
  }),

  resetPassword: ({ name, url, minutes }) => ({
    subject: 'Reset your RosterPro password',
    text: `Hi ${name},\n\nReset your password here:\n${url}\n\nThis link expires in ${minutes} minutes.`,
    html: layout({
      preheader: 'Reset your RosterPro password.',
      body: [
        html.heading('Reset your password'),
        html.p(`Hi ${html.escape(name)}, we received a request to reset your password.`),
        html.button('Choose a new password', url),
        html.muted(`This link expires in ${minutes} minutes. If you didn't ask for this, your password stays the same.`),
      ].join(''),
    }),
  }),

  mfaCode: ({ name, code, minutes }) => ({
    subject: `${code} is your RosterPro sign-in code`,
    text: `Hi ${name},\n\nYour sign-in code is ${code}. It expires in ${minutes} minutes.`,
    html: layout({
      preheader: `Your sign-in code is ${code}.`,
      body: [
        html.heading('Your sign-in code'),
        html.p(`Hi ${html.escape(name)}, enter this code to finish signing in.`),
        html.code(code),
        html.muted(`The code expires in ${minutes} minutes. Never share it — RosterPro staff will never ask for it.`),
      ].join(''),
    }),
  }),

  passwordChanged: ({ name }) => ({
    subject: 'Your RosterPro password was changed',
    text: `Hi ${name},\n\nYour password was just changed and all other sessions were signed out. If this wasn't you, contact your administrator.`,
    html: layout({
      preheader: 'Your password was changed.',
      body: [
        html.heading('Password changed'),
        html.p(`Hi ${html.escape(name)}, your password was just changed and every other session was signed out.`),
        html.muted("If this wasn't you, contact your RosterPro administrator straight away."),
      ].join(''),
    }),
  }),
};
