import { ACCESS } from '../../config/access.policy.js';
import { isoDate, query } from '../../lib/schema.js';
import { createReportService } from './report.service.js';

const xlsxHeaders = (reply, fileName) =>
  reply
    .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .header('Content-Disposition', `attachment; filename="${fileName}"`);

const dateRange = query({ from: isoDate, to: isoDate });

/** Mounted at /api/reports. */
export default async function reportRoutes(app) {
  const reports = createReportService();
  const view = app.access(ACCESS.viewReports);

  app.get('/workforce-cost', view, async (req) => reports.workforceCost(req.user));
  app.get('/workforce-cost.csv', view, async (req, reply) => {
    const { fileName, content } = await reports.csv(req.user);
    return reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="${fileName}"`).send(content);
  });
  app.get('/workforce-cost.pdf', view, async (req, reply) => {
    const { fileName, buffer } = await reports.pdf(req.user);
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="${fileName}"`).send(buffer);
  });
  app.get('/workforce-cost.xlsx', view, async (req, reply) => {
    const { fileName, buffer } = await reports.xlsx(req.user);
    return xlsxHeaders(reply, fileName).send(buffer);
  });

  app.get('/salary-register.xlsx', { ...view, schema: dateRange }, async (req, reply) => {
    const { fileName, buffer } = await reports.salaryRegisterXlsx(req.user, { from: req.query.from, to: req.query.to });
    return xlsxHeaders(reply, fileName).send(buffer);
  });
  app.get('/tax-summary.xlsx', view, async (req, reply) => {
    const { fileName, buffer } = await reports.taxSummaryXlsx(req.user, { financialYear: req.query.fy });
    return xlsxHeaders(reply, fileName).send(buffer);
  });
  app.get('/super-liability.xlsx', view, async (req, reply) => {
    const { fileName, buffer } = await reports.superLiabilityXlsx(req.user);
    return xlsxHeaders(reply, fileName).send(buffer);
  });
  app.get('/leave-liability.xlsx', view, async (req, reply) => {
    const { fileName, buffer } = await reports.leaveLiabilityXlsx(req.user);
    return xlsxHeaders(reply, fileName).send(buffer);
  });
}
