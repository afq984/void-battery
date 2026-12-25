import { lookup } from './data.ts';

type Names = Record<string, string>;

export function translateName(names: Names, name: string): string | null {
  return lookup(names, name.trim()) ?? null;
}

export const SUPPORT_SUFFIX_TC = '輔助';
const SUPPORT_SUFFIX_EN = ' Support';

/**
 * Translate a gem name to the bare English name PoB wants.
 *
 * `support` is what the caller knows from context: true when a stat template
 * says this is a support gem, false when it says it is not. It must be honoured
 * rather than guessed, since some names read as an active skill without the
 * suffix and a different support with it (嗜血 / 嗜血輔助).
 */
export function translateGem(names: Names, name: string, support?: boolean): string | null {
  name = name.trim();
  const suffixed = name.endsWith(SUPPORT_SUFFIX_TC);
  let candidates: string[];
  if (support && !suffixed) candidates = [name + SUPPORT_SUFFIX_TC, name];
  else if (support === false) candidates = [name];
  else if (suffixed) candidates = [name, name.slice(0, -SUPPORT_SUFFIX_TC.length)];
  else candidates = [name, name + SUPPORT_SUFFIX_TC];
  for (const candidate of candidates) {
    const english = lookup(names, candidate);
    if (english === undefined) continue;
    return english.endsWith(SUPPORT_SUFFIX_EN)
      ? english.slice(0, -SUPPORT_SUFFIX_EN.length)
      : english;
  }
  return null;
}

// League variants of uniques are a prefix on the unique's own name.
const UNIQUE_VARIANT_PREFIXES = ['追憶之 ', '穢生 '];

export function cleanName(name: string): string {
  for (const prefix of UNIQUE_VARIANT_PREFIXES) name = name.replaceAll(prefix, '');
  return name.replace(/<<set:[\p{L}\p{N}_]+>>/gu, '');
}

export function afterLast(text: string, separator: string): string {
  const at = text.lastIndexOf(separator);
  return at < 0 ? text : text.slice(at + separator.length);
}

/** Find the base type inside a magic item's affixed type line. */
export function translateMagicBase(names: Names, typeLine: string): string | null {
  const parts = afterLast(cleanName(typeLine), '精良的 ').match(/[^的之]+[的之]?/g) ?? [];
  let accumulated = '';
  for (const part of parts.reverse()) {
    accumulated = part + accumulated;
    const english = translateName(names, accumulated);
    if (english !== null) return english;
  }
  return null;
}
