import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

export type Errors<Field extends string> = Partial<Record<Field, string>>;

export type Parsed<Value, Field extends string> =
  { ok: true; value: Value } | { ok: false; errors: Errors<Field> };

export async function readForm(c: Context): Promise<FormData> {
  try {
    return await c.req.formData();
  } catch (cause) {
    throw new HTTPException(400, { message: 'The form could not be read.', cause });
  }
}

/** Reads the named text fields. Missing fields and files become empty text. */
export async function readFields<Field extends string>(
  c: Context,
  names: readonly Field[],
): Promise<Record<Field, string>> {
  const form = await readForm(c);
  return Object.fromEntries(
    names.map((name) => {
      const value = form.get(name);
      return [name, typeof value === 'string' ? value.trim() : ''];
    }),
  ) as Record<Field, string>;
}

/** Returns a message when the text is empty or too long. */
export function checkText(value: string, label: string, max: number): string | undefined {
  if (!value) return `Enter ${label}.`;
  if (value.length > max) return `Use ${max} characters or fewer.`;
}

export function checkEmail(value: string): string | undefined {
  if (value.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(value)) {
    return 'Enter an email address, such as name@company.com.';
  }
}

const MAX_URL = 2000;

/** Only https, so a link can never run a script or open an unsafe page. */
export function checkUrl(value: string): string | undefined {
  if (value.length > MAX_URL || !URL.canParse(value) || new URL(value).protocol !== 'https:') {
    return 'Enter a full link that starts with https://.';
  }
}

/** Keeps only the fields that have a message, and says if there are none. */
export function result<Value, Field extends string>(
  value: Value,
  errors: Errors<Field>,
): Parsed<Value, Field> {
  const found = Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
  return Object.keys(found).length
    ? { ok: false, errors: found as Errors<Field> }
    : { ok: true, value };
}
