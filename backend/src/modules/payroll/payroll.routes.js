import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, isoDate, query } from '../../lib/schema.js';
import { createPayrollService } from './payroll.service.js';

const sendFile = (reply, { fileName, content, buffer }, type) =>
  reply.header('Content-Type', type).header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer ?? content);

/** Mounted at /api/payroll. Pay runs and payslips (Modules 05–08). Employees use /api/me/payslips. */
export default async function payrollRoutes(app) {
  const payroll = createPayrollService(app);
  const run = app.access(ACCESS.runPayroll);

  app.get('/overview', { ...run, schema: query({ from: isoDate }) }, async (req) => payroll.overview(req.user, req.query));
  app.get('/runs', run, async (req) => ({ runs: await payroll.listRuns(req.user) }));
  app.post('/runs', { ...run, schema: body({ from: isoDate }) }, async (req) => ({ run: await payroll.calculate(req.user, req.body) }));
  app.delete('/runs/:id', { ...run, schema: idParams }, async (req) => {
    await payroll.discard(req.user, req.params.id);
    return { ok: true };
  });
  app.post('/runs/:id/approve', { ...run, schema: idParams }, async (req) => ({ run: await payroll.approve(req.user, req.params.id) }));
  app.post('/runs/:id/aba', { ...run, schema: idParams }, async (req) => ({ run: await payroll.generateAba(req.user, req.params.id) }));
  app.get('/runs/:id/aba', { ...run, schema: idParams }, async (req, reply) => sendFile(reply, await payroll.abaFile(req.user, req.params.id), 'text/plain; charset=us-ascii'));
  app.post('/runs/:id/stp', { ...run, schema: idParams }, async (req) => ({ run: await payroll.lodgeStp(req.user, req.params.id) }));

  app.get('/payslips/:id', { ...run, schema: idParams }, async (req) => ({ payslip: await payroll.payslip(req.user, req.params.id) }));
  app.get('/payslips/:id/pdf', { ...run, schema: idParams }, async (req, reply) => sendFile(reply, await payroll.payslipPdf(req.user, req.params.id), 'application/pdf'));
  app.post('/payslips/:id/send', { ...run, schema: idParams }, async (req) => payroll.resend(req.user, req.params.id));
}
