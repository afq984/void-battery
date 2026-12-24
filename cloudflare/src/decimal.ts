// The numbers a mod can carry, mirroring the Python implementation so both
// print the same digits:
//   Dec     a value read from the mod text (Python's Decimal, precision 28)
//   bigint  a variant's integer default
//   number  such a default after a division (Python's float)
export type Value = Dec | bigint | number;

const PRECISION = 28;
const pow10 = (n: number) => 10n ** BigInt(n);

export class Dec {
  readonly neg: boolean;
  readonly coef: bigint;
  readonly exp: number;

  constructor(neg: boolean, coef: bigint, exp: number) {
    const excess = coef.toString().length - PRECISION;
    if (excess > 0) {
      const unit = pow10(excess);
      const twice = (coef % unit) * 2n;
      coef /= unit;
      if (twice > unit || (twice === unit && coef % 2n === 1n)) coef += 1n;
      exp += excess;
    }
    this.neg = neg;
    this.coef = coef;
    this.exp = exp;
  }

  static parse(text: string): Dec {
    const [int, frac = ''] = text.replace(/^[+-]/, '').split('.');
    return new Dec(text[0] === '-', BigInt(int + frac), -frac.length);
  }

  mul(by: bigint): Dec {
    return new Dec(this.neg !== by < 0n, this.coef * abs(by), this.exp);
  }

  div(by: bigint): Dec {
    const neg = this.neg !== by < 0n;
    const divisor = abs(by);
    if (this.coef === 0n) return new Dec(neg, 0n, this.exp);
    const shift = Math.max(
      0,
      divisor.toString().length - this.coef.toString().length + PRECISION + 1,
    );
    const scaled = this.coef * pow10(shift);
    let coef = scaled / divisor;
    let exp = this.exp - shift;
    if (scaled % divisor !== 0n) {
      if (coef % 5n === 0n) coef += 1n; // sticky digit for correct rounding
    } else {
      while (exp < this.exp && coef % 10n === 0n) {
        coef /= 10n;
        exp += 1;
      }
    }
    return new Dec(neg, coef, exp);
  }

  compare(to: bigint): number {
    const signed = this.neg ? -this.coef : this.coef;
    const a = this.exp > 0 ? signed * pow10(this.exp) : signed;
    const b = this.exp < 0 ? to * pow10(-this.exp) : to;
    return a < b ? -1 : a > b ? 1 : 0;
  }

  toString(): string {
    const digits = this.coef.toString();
    const left = this.exp + digits.length;
    const plain = this.exp <= 0 && left > -6;
    const dot = plain ? left : 1;
    let text: string;
    if (dot <= 0) text = '0.' + '0'.repeat(-dot) + digits;
    else if (dot >= digits.length) text = digits + '0'.repeat(dot - digits.length);
    else text = digits.slice(0, dot) + '.' + digits.slice(dot);
    if (left !== dot) text += `E${left - dot < 0 ? '' : '+'}${left - dot}`;
    return (this.neg ? '-' : '') + text;
  }
}

const abs = (n: bigint) => (n < 0n ? -n : n);

export function multiply(value: Value, by: bigint): Value {
  if (value instanceof Dec) return value.mul(by);
  return typeof value === 'bigint' ? value * by : value * Number(by);
}

export function divide(value: Value, by: bigint): Value {
  return value instanceof Dec ? value.div(by) : Number(value) / Number(by);
}

export function compare(value: Value, to: bigint): number {
  if (value instanceof Dec) return value.compare(to);
  return value < to ? -1 : value > to ? 1 : 0;
}

export function formatValue(value: Value, plus: boolean): string {
  let text = value.toString();
  if (typeof value === 'number') {
    if (Object.is(value, -0)) text = '-0';
    if (Number.isInteger(value)) text += '.0';
  }
  return plus && !text.startsWith('-') ? '+' + text : text;
}
