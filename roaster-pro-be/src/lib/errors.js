/**
 * One error type for the whole API. The global error handler turns it into
 * `{ statusCode, code, message, fields? }`, which the frontend understands.
 *
 *   throw AppError.badRequest('TOKEN_INVALID', 'This link has expired.')
 *   throw AppError.badRequest('VALIDATION_ERROR', 'Check the form.', { email: 'Taken.' })
 */
export class AppError extends Error {
  constructor(statusCode, code, message, fields) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }

  static badRequest = (code, message, fields) => new AppError(400, code, message, fields);
  static unauthorized = (code, message, fields) => new AppError(401, code, message, fields);
  static forbidden = (code, message, fields) => new AppError(403, code, message, fields);
  static notFound = (code, message, fields) => new AppError(404, code, message, fields);
  static conflict = (code, message, fields) => new AppError(409, code, message, fields);
  static tooMany = (code, message, fields) => new AppError(429, code, message, fields);
}

const AJV_MESSAGES = {
  required: 'This field is required.',
  format: 'Enter a valid value.',
  minLength: 'This value is too short.',
  maxLength: 'This value is too long.',
  pattern: 'This value is not in the right format.',
  const: 'This field is required.',
};

/** Converts Fastify/Ajv validation errors into a `{ field: message }` map. */
export function validationFields(validation = []) {
  const fields = {};
  for (const v of validation) {
    const field = v.params?.missingProperty ?? v.instancePath.replace(/^\//, '').replace(/\//g, '.');
    if (field && !fields[field]) fields[field] = AJV_MESSAGES[v.keyword] ?? v.message;
  }
  return fields;
}
