import { ACCESS } from '../../config/access.policy.js';
import { createReportService } from './report.service.js';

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
}
