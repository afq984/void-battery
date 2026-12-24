import type { RawVariant } from './variant.ts';

/** What scripts/build.ts packs from the patcher's release files. */
export interface GameData {
  variants: RawVariant[];
  /** Target-language variant ids, one list per stat description. */
  targets: number[][];
  /** Symbolic source text -> [source variant id, targets id]. */
  index: Record<string, [number, number][]>;
  /** Variants with a gem name spliced in; these cannot be keyed by text. */
  indexable: [number, number][];
  /** Symbolic English text -> variant ids. */
  english: Record<string, number[]>;
  passives: Record<string, string>;
  names: Record<string, string>;
}

/** Own-property lookup: keys come from requests, so `constructor` must miss. */
export function lookup<T>(table: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}
