// Narrowing helpers for data that arrives from outside.
export type Unknown = Record<string, unknown>;

/** The value as a record, or an empty one. */
export const asObject = (value: unknown): Unknown => (value && typeof value === 'object' ? (value as Unknown) : {});
/** The value as an array, or an empty one. */
export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** The value if it is a string. */
export const asString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
/** The value if it is a number. */
export const asNumber = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);
