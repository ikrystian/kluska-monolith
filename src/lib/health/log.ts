/**
 * Logging for the health sync. One line per event, prefixed with `[health]`.
 *
 * Only ids, codes and counts belong here: never a token, never a health value
 * and never the body or the message of an upstream response. That is why an
 * error is reduced to its class name, its `code` and the place in the code
 * that threw it.
 */

export type HealthLogFields = Record<string, string | number | boolean | null | undefined>;

const MAX_LENGTH = 120;

/** One line, bounded: control characters (line breaks included) become spaces. */
function clean(value: string): string {
  const flat = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');
  return flat.length > MAX_LENGTH ? `${flat.slice(0, MAX_LENGTH - 1)}…` : flat;
}

function format(value: string | number | boolean | null): string {
  if (typeof value !== 'string') return String(value);
  const text = clean(value);
  // Quoted when it would otherwise break the `key=value` shape of the line.
  return text === '' || /[\s"=]/.test(text) ? JSON.stringify(text) : text;
}

function line(event: string, fields: HealthLogFields | undefined): string {
  const parts = [`[health] ${clean(event)}`];
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value !== undefined) parts.push(`${key}=${format(value)}`);
  }
  return parts.join(' ');
}

/**
 * Where the error was thrown: the first stack frame of our own code. A stack
 * starts with the message, and a message may itself contain lines that look
 * like frames, so only the part behind the message is searched. When the
 * message cannot be located (it was changed after the throw) nothing is returned.
 */
function thrownAt(error: Error): string | undefined {
  const stack = typeof error.stack === 'string' ? error.stack : '';
  const message = typeof error.message === 'string' ? error.message : '';
  const start = message ? stack.indexOf(message) : 0;
  if (start < 0) return undefined;

  const frames = stack
    .slice(start + message.length)
    .split('\n')
    .filter(row => /^\s+at\s/.test(row))
    .map(row => row.trim().replace(/^at\s+/, ''));
  return frames.find(frame => !frame.includes('node_modules') && !frame.includes('node:')) ?? frames[0];
}

/** `ECONNRESET`, `auth_failed`, `11000`… Anything longer or stranger is not a code and is left out. */
const CODE_RE = /^[\w.:-]{1,64}$/;

function codeOf(value: unknown): string | number | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const code: unknown = (value as { code?: unknown }).code;
  if (typeof code === 'number') return code;
  return typeof code === 'string' && CODE_RE.test(code) ? code : undefined;
}

function describe(error: unknown): HealthLogFields {
  if (!(error instanceof Error)) return { error: typeof error };
  const described: HealthLogFields = { error: typeof error.name === 'string' ? error.name : 'Error' };
  // A failed `fetch` keeps the network code (ECONNREFUSED…) on its cause.
  const code = codeOf(error) ?? codeOf(error.cause);
  if (code !== undefined) described.code = code;
  const at = thrownAt(error);
  if (at) described.at = at;
  return described;
}

export function healthLog(event: string, fields?: HealthLogFields): void {
  console.info(line(event, fields));
}

/**
 * Logs a failure without its message: messages of upstream and database
 * errors can quote tokens, e-mail addresses or stored values.
 */
export function healthLogError(event: string, error: unknown, fields?: HealthLogFields): void {
  console.error(line(event, { ...fields, ...describe(error) }));
}
