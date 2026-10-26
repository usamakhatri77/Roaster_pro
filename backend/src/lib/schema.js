/**
 * JSON Schema building blocks shared by every module's `*.schemas.js`.
 * Fastify validates requests with them before handlers run; failures become
 * `400 VALIDATION_ERROR` with a `fields` map (see lib/errors.js).
 */
export const str = (maxLength = 200, extra = {}) => ({ type: 'string', minLength: 1, maxLength, ...extra });
export const optionalStr = (maxLength = 200) => ({ type: 'string', maxLength });
export const objectId = { type: 'string', pattern: '^[a-f0-9]{24}$' };
export const nullableObjectId = { anyOf: [objectId, { type: 'null' }] };
export const isoDate = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
export const hhmm = { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' };
export const ids = { type: 'array', items: objectId, minItems: 1, maxItems: 500 };

/** `{ body: … }` with `additionalProperties: false`. Every property is required unless listed. */
export const body = (properties, required = Object.keys(properties)) => ({
  body: { type: 'object', additionalProperties: false, properties, required },
});

export const idParams = { params: { type: 'object', properties: { id: objectId }, required: ['id'] } };

export const query = (properties, required = []) => ({
  querystring: { type: 'object', additionalProperties: false, properties, required },
});
