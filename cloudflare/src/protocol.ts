/** The body of POST /api/translate, shared by the Worker and the page. */
export const KINDS = ['mods', 'names', 'gems', 'magic'] as const;
export type Kind = (typeof KINDS)[number];
export type Batch = Partial<Record<Kind, string[]>>;
/** Same shape and order as the request; null where there is no translation. */
export type Translations = Partial<Record<Kind, (string | null)[]>>;

/** The page splits larger characters; this keeps each request well inside the
 *  free plan's 10 ms of CPU. The Worker rejects anything bigger. */
export const MAX_BATCH = 150;
export const MAX_BODY_BYTES = 128 * 1024;
export const MAX_STRING_LENGTH = 2000;
