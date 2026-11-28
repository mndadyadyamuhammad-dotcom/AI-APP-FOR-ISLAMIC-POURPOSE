export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function parseBody(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues?.[0];
    const path = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    throw new HttpError(400, `${path}${issue?.message || 'Invalid request.'}`, 'invalid_input');
  }
  return result.data;
}
