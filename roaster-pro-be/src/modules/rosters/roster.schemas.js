import { body, hhmm, idParams, isoDate, nullableObjectId, objectId, optionalStr, query, str } from '../../lib/schema.js';
import { SHIFT_TYPES } from './shift.model.js';
import { REQUEST_TYPES } from './shift-request.model.js';

const days = { type: 'integer', default: 7 };
const period = { from: isoDate, days };

const shiftFields = {
  employee: nullableObjectId,
  outlet: objectId,
  date: isoDate,
  start: hhmm,
  end: hhmm,
  position: optionalStr(60),
  type: { type: 'string', enum: SHIFT_TYPES },
  notes: optionalStr(300),
};

export const periodQuerySchema = query(period, ['from']);
export const periodBodySchema = body(period, ['from']);

export const createShiftSchema = body(shiftFields, ['outlet', 'date', 'start', 'end']);
export const updateShiftSchema = {
  ...idParams,
  body: { type: 'object', additionalProperties: false, minProperties: 1, properties: shiftFields },
};

export const saveTemplateSchema = body({ name: str(80), ...period }, ['name', 'from']);
export const applyTemplateSchema = { ...idParams, ...body({ from: isoDate }) };

export const listRequestsSchema = query({ status: { type: 'string', enum: ['pending', 'approved', 'declined', 'cancelled', 'all'], default: 'pending' } });
export const createRequestSchema = body(
  { type: { type: 'string', enum: REQUEST_TYPES }, shift: objectId, target: objectId, note: optionalStr(300) },
  ['type', 'shift'],
);
export const decideRequestSchema = { ...idParams, ...body({ approve: { type: 'boolean' }, note: optionalStr(300) }, ['approve']) };
