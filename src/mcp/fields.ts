// Describes a tool's inputs once: what we publish, and how we read what actually arrives.
// We publish a strict schema and read forgivingly ("dishId", "2", "yes"), because every assistant is a little
// different.
import type { StandardSchemaWithJSON } from '@modelcontextprotocol/server';

export type Field<T, Required extends boolean = boolean> = {
  schema: Record<string, unknown>;
  /** Other names an assistant may use for it. */
  also: string[];
  required: Required;
  /** The value, or undefined when it cannot be understood. */
  read: (value: unknown) => T | undefined;
};
export type Fields = Record<string, Field<any>>;
type ValueOf<F> = F extends Field<infer T> ? T : never;
type Args<F extends Fields> = { [K in keyof F as F[K]['required'] extends true ? K : never]: ValueOf<F[K]> } & {
  [K in keyof F as F[K]['required'] extends true ? never : K]?: ValueOf<F[K]>;
};

/**
 * What a tool receives. Problems are reported here so that our own refusal answers them, not the library's plain
 * text.
 */
export type Reading<F extends Fields> = { args: Args<F>; unreadable: string[]; unknown: string[] };

// ---------- The kinds of field

export const text = (description: string, also: string[] = []): Field<string, false> => ({
  schema: { type: 'string', description },
  also,
  required: false,
  read: value => {
    const one = Array.isArray(value) && value.length === 1 ? value[0] : value;
    return typeof one === 'string' || typeof one === 'number' ? clean(String(one)) : undefined;
  },
});
/** Longer text is never a dish, a name or an id, and reading it would keep the server busy. */
const LONGEST_TEXT = 300;
/** Postgres cannot store the character with code 0. */
const clean = (value: string) => value.slice(0, LONGEST_TEXT).replaceAll('\0', '').trim();

/** Ids of dishes and restaurants, such as D0001: "d0001" means the same. */
export const catalogueId = (description: string, also: string[]): Field<string, false> => {
  const field = text(description, also);
  return { ...field, read: value => field.read(value)?.toUpperCase() };
};

export const number = (
  description: string,
  also: string[] = [],
  range: { min?: number; max?: number } = {},
): Field<number, false> => ({
  schema: {
    type: 'number',
    description,
    ...(range.min !== undefined && { minimum: range.min }),
    ...(range.max !== undefined && { maximum: range.max }),
  },
  also,
  required: false,
  read: value => {
    const parsed = toNumber(value);
    return Number.isNaN(parsed) || parsed < (range.min ?? -Infinity) || parsed > (range.max ?? Infinity)
      ? undefined
      : parsed;
  },
});

/** Never "unreadable": NaN goes through, and the cart answers with INVALID_QUANTITY, which says what is allowed. */
export const quantity = (description: string): Field<number, false> => ({
  schema: { type: 'integer', description },
  also: ['qty', 'count', 'amount', 'portions', 'servings', 'number', 'how_many'],
  required: false,
  read: toNumber,
});

export const yesNo = (description: string, also: string[] = []): Field<boolean, false> => ({
  schema: { type: 'boolean', description },
  also,
  required: false,
  read: value => {
    const word = String(value).trim().toLowerCase();
    if (['true', 'yes', '1', 'veg'].includes(word)) return true;
    if (['false', 'no', '0'].includes(word)) return false;
  },
});

/** A list of words. "paneer, mushroom" is read as two. */
export const words = (description: string, also: string[] = []): Field<string[], false> => ({
  schema: { type: 'array', items: { type: 'string' }, description },
  also,
  required: false,
  read: value => {
    const list = typeof value === 'string' ? value.split(',') : value;
    if (!Array.isArray(list) || list.some(word => typeof word !== 'string')) return undefined;
    return list.map(clean).filter(Boolean).slice(0, 20);
  },
});

export const required = <T>(field: Field<T>): Field<T, true> => ({ ...field, required: true });

function toNumber(value: unknown) {
  const plain =
    typeof value === 'string'
      ? value.replace(/^\s*(₹|rs\.?)\s*/i, '').trim()
      : Array.isArray(value)
        ? value.join()
        : value;
  return typeof plain === 'number' || (typeof plain === 'string' && plain !== '') ? Number(plain) : NaN;
}

// ---------- Reading all of them

const isMissing = (value: unknown) => value === undefined || value === null || value === '';

export function readArguments<F extends Fields>(fields: F, sent: unknown): Reading<F> {
  if (sent !== undefined && (typeof sent !== 'object' || sent === null || Array.isArray(sent))) {
    return { args: {} as Args<F>, unreadable: ['arguments'], unknown: [] };
  }
  const given = Object.entries(sent ?? {}).filter(([, value]) => !isMissing(value));
  const args: Record<string, unknown> = {};
  const unreadable: string[] = [];
  const used = new Set<string>();

  for (const [name, field] of Object.entries(fields)) {
    const matches = given.filter(([key]) => key === name || field.also.includes(key));
    matches.forEach(([key]) => used.add(key));
    const [, value] = matches.find(([key]) => key === name) ?? matches[0] ?? []; // the official name wins
    if (value === undefined) {
      if (field.required) unreadable.push(name);
      continue;
    }
    const read = field.read(value);
    if (read === undefined) unreadable.push(name);
    else args[name] = read;
  }
  return { args: args as Args<F>, unreadable, unknown: given.map(([key]) => key).filter(key => !used.has(key)) };
}

/** The form the MCP library wants: a JSON schema to publish and a function to read with. */
export function inputSchema<F extends Fields>(fields: F): StandardSchemaWithJSON<unknown, Reading<F>> {
  const published = {
    type: 'object',
    properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.schema])),
    required: Object.keys(fields).filter(name => fields[name]!.required),
    additionalProperties: false,
  };
  return {
    '~standard': {
      version: 1,
      vendor: 'twiggy',
      validate: sent => ({ value: readArguments(fields, sent) }),
      jsonSchema: { input: () => published, output: () => published },
    },
  };
}
