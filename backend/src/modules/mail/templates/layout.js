/**
 * Shared email chrome, styled after the RosterPro auth screens (brand indigo, rounded card).
 * Email clients need inline styles, so this is plain strings, not CSS files.
 */
const BRAND = '#4318FF';
const HEADING = '#2B3674';
const BODY = '#1B254B';
const MUTED = '#A3AED0';

const escape = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const html = {
  escape,
  heading: (text) => `<h1 style="margin:0 0 12px;font:800 24px/1.25 Arial,sans-serif;color:${HEADING}">${escape(text)}</h1>`,
  p: (text) => `<p style="margin:0 0 16px;font:400 15px/1.6 Arial,sans-serif;color:${BODY}">${text}</p>`,
  button: (label, url) =>
    `<p style="margin:24px 0"><a href="${escape(url)}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:${BRAND};color:#fff;font:600 15px Arial,sans-serif;text-decoration:none">${escape(label)}</a></p>`,
  code: (value) =>
    `<p style="margin:24px 0;font:800 34px/1 'Courier New',monospace;letter-spacing:10px;color:${HEADING}">${escape(value)}</p>`,
  muted: (text) => `<p style="margin:16px 0 0;font:400 13px/1.6 Arial,sans-serif;color:${MUTED}">${text}</p>`,
};

export function layout({ preheader = '', body }) {
  return `<!doctype html>
<html><body style="margin:0;background:#F4F7FE;padding:32px 16px">
  <span style="display:none;max-height:0;overflow:hidden">${escape(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:20px;padding:40px 36px" cellpadding="0" cellspacing="0"><tr><td>
      <p style="margin:0 0 28px;font:800 20px Arial,sans-serif;color:${BRAND}">RosterPro</p>
      ${body}
    </td></tr></table>
    <p style="margin:20px 0 0;font:400 12px Arial,sans-serif;color:${MUTED}">RosterPro · Rosters, hours and payroll in one place.</p>
  </td></tr></table>
</body></html>`;
}
