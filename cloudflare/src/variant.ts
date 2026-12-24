import { Dec, compare, divide, formatValue, multiply } from './decimal.ts';
import type { Value } from './decimal.ts';

/** [source text, ranges, flags] */
export type RawVariant = [string, string[], [string, number | string | number[] | null][]];

const PLACEHOLDER = /(?:(\+?)\{([^}]*)\})|((?<!\d)[+-]?\d+(?:\.\d+)?)/g;
export const NUMBER = /(?<!\d)[+-]?\d+(?:\.\d+)?/g;

type Transform = { mul: bigint } | { div: bigint };

// How the game scales a stat's raw value before showing it. Only transforms
// that round-trip exactly belong here: variants sharing a symbolic key are
// tried too, so an inexact one corrupts unrelated mods. That is why
// divide_by_twenty_then_double_0dp, times_one_point_five, 30%_of_value and
// 60%_of_value are deliberately absent.
const FLAGS = new Map<string, Transform>([
  ['negate', { mul: -1n }],
  ['double', { mul: 2n }],
  ['negate_and_double', { mul: -2n }],
  ['times_twenty', { mul: 20n }],
  ['divide_by_two', { div: 2n }],
  ['divide_by_three', { div: 3n }],
  ['divide_by_four', { div: 4n }],
  ['divide_by_five', { div: 5n }],
  ['divide_by_six', { div: 6n }],
  ['divide_by_ten', { div: 10n }],
  ['divide_by_twelve', { div: 12n }],
  ['divide_by_fifteen', { div: 15n }],
  ['divide_by_twenty', { div: 20n }],
  ['divide_by_one_hundred', { div: 100n }],
  ['divide_by_one_thousand', { div: 1000n }],
  ['deciseconds_to_seconds', { div: 10n }],
  ['milliseconds_to_seconds', { div: 1000n }],
  ['per_minute_to_per_second', { div: 60n }],
]);

/** The value transform a flag applies; precision suffixes do not scale. */
export function resolveFlag(flag: string): Transform | undefined {
  for (;;) {
    const transform = FLAGS.get(flag);
    if (transform) return transform;
    const stripped = flag.replace(/(_if_required|_[0-4]dp)$/, '');
    if (stripped === flag) return undefined;
    flag = stripped;
  }
}

const INDEXABLE_SUPPORT_FLAGS = ['display_indexable_support', 'display_indexable_non_active_support'];
const INDEXABLE_FLAGS = ['display_indexable_skill', ...INDEXABLE_SUPPORT_FLAGS];
const IGNORED_FLAGS = ['reminderstring', 'ReminderTextLifeLeech', '2reminderstring'];

function parseBound(part: string): bigint | null {
  if (part === '' || part === '#') return null;
  return BigInt(part.replace(/#$/, '')); // 3.30 writes closed bounds as `N#`
}

function splitRange(range: string): [bigint | null, bigint | null] {
  const [low, high] = range.split('|');
  return [parseBound(low), high === undefined ? parseBound(low) : parseBound(high)];
}

export function qualifyRange(value: Value, range: string): boolean {
  if (range.startsWith('!')) return compare(value, parseBound(range.slice(1))!) !== 0;
  const [low, high] = splitRange(range);
  return (low === null || compare(value, low) >= 0) && (high === null || compare(value, high) <= 0);
}

export function rangeDefault(range: string): bigint {
  if (range.startsWith('!')) return parseBound(range.slice(1))! + 1n;
  const [low, high] = splitRange(range);
  return low ?? high ?? 1n;
}

function fixSource(source: string): string {
  let n = 0;
  return source.replace(/%d%/g, () => `%${++n}%`);
}

export function symbolic(source: string): string {
  return fixSource(source).replace(PLACEHOLDER, '#');
}

export function isIndexable(raw: RawVariant): boolean {
  return raw[2].some(([flag, at]) => INDEXABLE_FLAGS.includes(flag) && at !== null);
}

type Slot = { constant: string } | { position: number; prefix: string; signed: boolean; plus: boolean };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

export class Variant {
  readonly symbolic: string;
  readonly ranges: string[];
  /** Positions filled with a gem name; true if the template says "support". */
  readonly gems = new Map<number, boolean>();
  private readonly transforms: Transform[][];
  private readonly literals: string[] = [];
  private readonly slots: Slot[] = [];
  private pattern?: RegExp;

  constructor([rawSource, ranges, flags]: RawVariant) {
    const source = fixSource(rawSource);
    this.symbolic = symbolic(rawSource);
    this.ranges = ranges;
    this.transforms = ranges.map(() => []);
    for (const [flag, at] of flags) {
      const first = Array.isArray(at) ? at[0] : at;
      if (first === null || first === undefined || IGNORED_FLAGS.includes(flag)) continue;
      const position = Number(first) - 1;
      const transform = resolveFlag(flag);
      if (transform && !this.transforms.at(position)!.includes(transform)) {
        this.transforms.at(position)!.push(transform);
      }
      if (INDEXABLE_FLAGS.includes(flag)) {
        this.gems.set(position, INDEXABLE_SUPPORT_FLAGS.includes(flag) || this.gems.get(position) === true);
      }
    }
    let end = 0;
    let auto = 0;
    for (const match of source.matchAll(PLACEHOLDER)) {
      this.literals.push(source.slice(end, match.index));
      end = match.index + match[0].length;
      if (match[3] !== undefined) {
        this.slots.push({ constant: match[3] });
        continue;
      }
      const [position, ...options] = match[2].split(':');
      this.slots.push({
        position: position === '' ? auto++ : Number(position),
        prefix: match[1],
        signed: options.join(':').includes('+'),
        plus: match[2].includes('+'),
      });
    }
    this.literals.push(source.slice(end));
  }

  qualify(values: (Value | string)[]): boolean {
    return this.ranges.every(
      (range, i) => i >= values.length || this.gems.has(i) || qualifyRange(values[i] as Value, range),
    );
  }

  format(values: (Value | string)[]): string {
    if (values.length !== this.ranges.length) throw new Error('value count mismatch');
    const shown = values.map((value, i) =>
      typeof value === 'string'
        ? value
        : this.transforms[i].reduce<Value>(
            (v, t) => ('mul' in t ? multiply(v, t.mul) : divide(v, t.div)),
            value,
          ),
    );
    return this.fill((slot) => {
      if ('constant' in slot) return slot.constant;
      const value = shown[slot.position];
      return slot.prefix + (typeof value === 'string' ? value : formatValue(value, slot.plus));
    });
  }

  /**
   * Read the values out of a mod whose symbolic text equals this variant's.
   * The literal text is therefore known to agree, so only the numbers need
   * checking. This avoids compiling a RegExp per variant, which dominated the
   * Worker's CPU time.
   */
  match(numbers: string[]): Value[] | null {
    if (numbers.length !== this.slots.length) return null;
    const values = this.defaults();
    for (const [i, slot] of this.slots.entries()) {
      const text = numbers[i];
      if ('constant' in slot) {
        if (slot.constant !== text) return null;
        continue;
      }
      if (slot.prefix ? text[0] !== '+' : slot.signed ? !/^[+-]/.test(text) : text[0] === '+') return null;
      values[slot.position] = Dec.parse(text);
    }
    return this.unscale(values) as Value[];
  }

  /** As `match`, for variants with a gem name where a number would go. */
  matchText(mod: string): (Value | string)[] | null {
    this.pattern ??= new RegExp(
      '^' +
        this.fill((slot) => {
          if ('constant' in slot) return escape(slot.constant);
          if (this.gems.has(slot.position)) return '([^\\n]+?)';
          if (slot.prefix) return '(\\+-?\\d+(?:\\.\\d+)?)';
          return slot.signed ? '([+-]\\d+(?:\\.\\d+)?)' : '(-?\\d+(?:\\.\\d+)?)';
        }, escape) +
        '$',
    );
    const match = this.pattern.exec(mod);
    if (!match) return null;
    const values = this.defaults();
    let group = 1;
    for (const slot of this.slots) {
      if ('constant' in slot) continue;
      const text = match[group++];
      values[slot.position] = this.gems.has(slot.position) ? text : Dec.parse(text);
    }
    return this.unscale(values);
  }

  private defaults(): (Value | string)[] {
    return this.ranges.map(rangeDefault);
  }

  private unscale(values: (Value | string)[]): (Value | string)[] {
    return values.map((value, i) =>
      typeof value === 'string'
        ? value
        : this.transforms[i].reduce<Value>(
            (v, t) => ('mul' in t ? divide(v, t.mul) : multiply(v, t.div)),
            value,
          ),
    );
  }

  private fill(slot: (slot: Slot) => string, literal = (text: string) => text): string {
    let out = literal(this.literals[0]);
    this.slots.forEach((s, i) => (out += slot(s) + literal(this.literals[i + 1])));
    return out;
  }
}
