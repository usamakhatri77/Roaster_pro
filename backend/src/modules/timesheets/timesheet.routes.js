import { ACCESS } from '../../config/access.policy.js';
import { body, idParams, ids, isoDate, objectId, query, str } from '../../lib/schema.js';
import { listGeoAlerts } from '../geofence/geofence.service.js';
import { ENTRY_STATUSES } from './time-entry.model.js';
import { createTimesheetService } from './timesheet.service.js';

const range = { from: isoDate, to: isoDate };
const listSchema = query({ ...range, status: { type: 'string', enum: ENTRY_STATUSES }, outlet: objectId, employee: objectId }, ['from', 'to']);
const rangeSchema = query(range, ['from', 'to']);
const approveSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: { ids, ...range, cleanOnly: { type: 'boolean', default: false } },
    anyOf: [{ required: ['ids'] }, { required: ['from', 'to'] }],
  },
};

/** Mounted at /api/timesheets. Manager review and payroll processing. Employees clock in via /api/me. */
export default async function timesheetRoutes(app) {
  const timesheets = createTimesheetService();
  const view = app.access(ACCESS.viewWorkforce);

  app.get('/', { ...view, schema: listSchema }, async (req) => ({ entries: await timesheets.list(req.user, req.query) }));
  app.get('/summary', { ...view, schema: rangeSchema }, async (req) => timesheets.summary(req.user, req.query));
  app.get('/attendance', view, async (req) => ({ attendance: await timesheets.attendanceNow(req.user) }));
  app.get('/geofence-alerts', { ...view, schema: rangeSchema }, async (req) => ({ alerts: await listGeoAlerts(req.user.company._id, req.query) }));

  app.get('/export.csv', { ...view, schema: rangeSchema }, async (req, reply) => {
    const { from, to } = req.query;
    reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="timesheets_${from}_${to}.csv"`);
    // BOM so Excel reads UTF-8 names correctly.
    return `﻿${await timesheets.exportCsv(req.user, req.query)}`;
  });

  app.post('/approve', { ...app.access(ACCESS.approveTimesheets), schema: approveSchema }, async (req) => timesheets.approve(req.user, req.body));
  app.post('/:id/query', { ...app.access(ACCESS.approveTimesheets), schema: { ...idParams, ...body({ note: str(300) }) } }, async (req) =>
    timesheets.query(req.user, req.params.id, req.body),
  );
  app.post('/process', { ...app.access(ACCESS.processTimesheets), schema: body({ ids }) }, async (req) => timesheets.process(req.user, req.body));
}
