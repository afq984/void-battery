import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameData } from '../src/data.ts';
import { isIndexable, symbolic } from '../src/variant.ts';
import type { RawVariant } from '../src/variant.ts';

interface Description {
  keys: string[];
  langs: Record<string, { source: string; ranges: string[]; flags: RawVariant[2] }[]>;
}

const SOURCE = 'Traditional Chinese';
const TARGET = '';

/** Index the patcher's release files so the Worker only has to parse JSON. */
export function pack(release: string): GameData {
  const read = (name: string) => JSON.parse(readFileSync(join(release, name), 'utf8'));
  const variants: RawVariant[] = [];
  const ids = new Map<string, number>();
  const intern = (v: Description['langs'][string][number]) => {
    const raw: RawVariant = [v.source, v.ranges, v.flags];
    const key = JSON.stringify(raw);
    if (!ids.has(key)) ids.set(key, variants.push(raw) - 1);
    return ids.get(key)!;
  };
  // Maps, so that a key such as "constructor" cannot collide.
  const index = new Map<string, [number, number][]>();
  const english = new Map<string, number[]>();
  const add = <T>(map: Map<string, T[]>, key: string, value: T) => {
    if (!map.get(key)?.push(value)) map.set(key, [value]);
  };
  const targets: number[][] = [];
  const indexable: [number, number][] = [];

  for (const { keys, langs } of read('stat_descriptions.json') as Description[]) {
    if (!langs[TARGET]) {
      console.warn('no English translation:', keys.join(' '));
      continue;
    }
    const target = targets.push(langs[TARGET].map(intern)) - 1;
    for (const id of targets[target]) {
      if (!isIndexable(variants[id])) add(english, symbolic(variants[id][0]), id);
    }
    for (const id of (langs[SOURCE] ?? langs[TARGET]).map(intern)) {
      if (isIndexable(variants[id])) indexable.push([id, target]);
      else add(index, symbolic(variants[id][0]), [id, target]);
    }
  }
  return {
    variants,
    targets,
    index: Object.fromEntries(index),
    indexable,
    english: Object.fromEntries(english),
    passives: read('passives.json'),
    names: { ...read('words.json'), ...read('bases.json') },
  };
}
