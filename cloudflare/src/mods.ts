import { lookup } from './data.ts';
import type { GameData } from './data.ts';
import { SUPPORT_SUFFIX_TC, translateGem } from './names.ts';
import { NUMBER, Variant } from './variant.ts';

const ALLOCATES_TC = '配置 ';

// 3.30 wraps spliced names as [internalId|displayText]. Templates that contain
// a link themselves must match the raw text, so unwrap only as a fallback.
const WIKI_LINK = /\[[^\]|]+\|([^\]]+)\]/g;

// Eldritch implicits have a presence condition folded into the line. TW labels
// Unique Enemy as 傳奇頭目 (a known mistranslation).
const PRESENCE_PREFIXES = [
  ['在巔峰頭目面前時，', 'While a Pinnacle Atlas Boss is in your Presence, '],
  ['在傳奇頭目面前時，', 'While a Unique Enemy is in your Presence, '],
];

// https://github.com/afq984/void-battery/issues/3
const CLUSTER_TC = '附加的小型天賦給予：';
const CLUSTER_EN = 'Added Small Passive Skills grant: ';

const FORBIDDEN_GEM = /(若禁忌[^\n][^\n]上有符合的詞綴，配置 )([^\n]*)/;
const IMPOSSIBLE_ESCAPE = /(天賦樹中在範圍)([^\n]+?)(內未連結的天賦仍然可以配置\n通途)/;
// Rendered from the item template, not from a stat description.
const GRANTS_SKILL = /^賦予等級 (\d+) 的 (?:\[[^\]|]*\|)?([^[\]|]+?)\]?\n?$/;

const isAscii = (text: string) => !/[^\x00-\x7f]/.test(text);
const symbolise = (mod: string) => mod.replace(NUMBER, '#');

export class Translator {
  private readonly data: GameData;
  private readonly cache: (Variant | undefined)[];

  constructor(data: GameData) {
    this.data = data;
    this.cache = new Array(data.variants.length);
  }

  /** The English mod, or null if it cannot be translated. */
  translate(mod: string): string | null {
    const direct = this.once(mod);
    if (direct !== null) return direct;
    const unwrapped = mod.replace(WIKI_LINK, '$1');
    if (unwrapped !== mod) {
      const translated = this.once(unwrapped);
      if (translated !== null) return translated;
      if (this.isEnglish(unwrapped)) return unwrapped;
    }
    return this.isEnglish(mod) ? mod : null;
  }

  private variant(id: number): Variant {
    return (this.cache[id] ??= new Variant(this.data.variants[id]));
  }

  private once(mod: string): string | null {
    for (const [pattern, key] of [
      [FORBIDDEN_GEM, '$1#'],
      [IMPOSSIBLE_ESCAPE, '$1#$3'],
    ] as const) {
      const match = pattern.exec(mod);
      if (match?.index === 0) return this.withPassive(mod.replace(pattern, key), match[2]);
    }
    const granted = GRANTS_SKILL.exec(mod);
    if (granted) {
      const name = translateGem(this.data.names, granted[2], false);
      return name === null ? null : `Grants Level ${granted[1]} ${name}`;
    }
    for (const [chinese, english] of PRESENCE_PREFIXES) {
      if (!mod.startsWith(chinese)) continue;
      const rest = this.translate(mod.slice(chinese.length));
      return rest === null ? null : english + rest;
    }
    if (mod.startsWith(ALLOCATES_TC)) {
      const name = lookup(this.data.passives, mod.slice(ALLOCATES_TC.length).trim());
      return name === undefined ? null : 'Allocates ' + name;
    }

    let candidates = lookup(this.data.index, symbolise(mod));
    let prefix = '';
    if (!candidates && mod.startsWith(CLUSTER_TC)) {
      prefix = CLUSTER_EN;
      mod = mod.slice(CLUSTER_TC.length);
      candidates = lookup(this.data.index, symbolise(mod));
      if (!candidates) return this.isEnglish(mod) ? prefix + mod : null;
    }
    const translated = this.byKey(mod, candidates ?? []) ?? this.byGemName(mod);
    return translated === null ? null : prefix + translated;
  }

  private byKey(mod: string, candidates: [number, number][]): string | null {
    const numbers = mod.match(NUMBER) ?? [];
    for (const [id, targets] of candidates) {
      const source = this.variant(id);
      const values = source.match(numbers);
      if (!values || !source.qualify(values)) continue;
      for (const target of this.data.targets[targets]) {
        const variant = this.variant(target);
        if (variant.qualify(values)) return variant.format(values);
      }
    }
    return null;
  }

  /** There are only a handful of these, so trying each in turn is cheap. */
  private byGemName(mod: string): string | null {
    candidates: for (const [id, targets] of this.data.indexable) {
      const source = this.variant(id);
      const values = source.matchText(mod);
      if (!values || !source.qualify(values)) continue;
      for (const [position, support] of source.gems) {
        const name = this.gemName(values[position] as string, support);
        if (name === null) continue candidates;
        values[position] = name;
      }
      for (const target of this.data.targets[targets]) {
        const variant = this.variant(target);
        if (variant.qualify(values)) return variant.format(values);
      }
    }
    return null;
  }

  /** Up to 3.30.0d the template supplied 輔助; later the name carries it. */
  private gemName(name: string, support: boolean): string | null {
    const { names } = this.data;
    if (!support) return translateGem(names, name, false);
    const legacy = ' ' + SUPPORT_SUFFIX_TC;
    if (name.endsWith(legacy)) return translateGem(names, name.slice(0, -legacy.length), true);
    return translateGem(names, name, name.endsWith(SUPPORT_SUFFIX_TC) ? undefined : true);
  }

  private withPassive(key: string, passive: string): string | null {
    const candidates = lookup(this.data.index, key);
    const name = lookup(this.data.passives, passive);
    if (!candidates || name === undefined) return null;
    const target = this.variant(this.data.targets[candidates[0][1]][0]);
    return target.symbolic.replaceAll('#', () => name);
  }

  /** TW sometimes returns a line that is already English; keep real ones. */
  private isEnglish(mod: string): boolean {
    if (!isAscii(mod)) return false;
    const numbers = mod.match(NUMBER) ?? [];
    return (lookup(this.data.english, symbolise(mod)) ?? []).some((id) => {
      const variant = this.variant(id);
      const values = variant.match(numbers);
      return values !== null && variant.qualify(values);
    });
  }
}
