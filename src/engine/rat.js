/**
 * rat.js — 小数の定数の正確な値（有理数。ADR-002）
 *
 * Go の定数の計算は正確に行う（0.1 + 0.2 は定数なら 0.3 ちょうど。変数の 0.1 + 0.2 は 0.30000000000000004）。
 * 型の検査（check.js）は、小数の定数を Rat で持ち、型が決まったときに float64・float32 に丸める。
 * valueOf は近い小数を返すので、Number(r)・r < 3 のような使い方もできる。
 */

const abs = (b) => (b < 0n ? -b : b);
function gcd(a, b) {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Rat {
  constructor(num, den = 1n) {
    if (den === 0n) throw new RangeError('Rat: 0 で割った');
    if (den < 0n) { num = -num; den = -den; }
    const g = gcd(num, den) || 1n;
    this.num = num / g;
    this.den = den / g;
  }

  /** 10 進・16 進の小数のリテラル（1.5e10・.5・0x1p-2・1_000.5） */
  static parse(text) {
    const s = text.replace(/_/g, '');
    if (/^0[xX]/.test(s)) {
      const m = /^0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([+-]?\d+))?$/.exec(s);
      const frac = m[2] ?? '';
      const mant = BigInt(`0x${(m[1] || '0') + frac || '0'}`);
      const e = Number(m[3] ?? 0) - 4 * frac.length;
      return e >= 0 ? new Rat(mant << BigInt(e)) : new Rat(mant, 1n << BigInt(-e));
    }
    const m = /^(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    const frac = m[2] ?? '';
    const digits = BigInt((m[1] || '') + frac || '0');
    const e = Number(m[3] ?? 0) - frac.length;
    return e >= 0 ? new Rat(digits * 10n ** BigInt(e)) : new Rat(digits, 10n ** BigInt(-e));
  }

  /** double の値をそのまま（2 進の値を正確に） */
  static fromNumber(x) {
    if (!Number.isFinite(x)) throw new RangeError('Rat: 有限でない');
    if (Number.isInteger(x)) return new Rat(BigInt(x));
    const dv = new DataView(new ArrayBuffer(8));
    dv.setFloat64(0, x);
    const hi = dv.getUint32(0), lo = dv.getUint32(4);
    const exp = (hi >>> 20) & 0x7ff;
    let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let e;
    if (exp === 0) e = -1074; else { m |= 1n << 52n; e = exp - 1075; }
    if (hi >>> 31) m = -m;
    return e >= 0 ? new Rat(m << BigInt(e)) : new Rat(m, 1n << BigInt(-e));
  }

  static from(v) {
    if (v instanceof Rat) return v;
    if (typeof v === 'bigint') return new Rat(v);
    return Rat.fromNumber(v);
  }

  add(o) { o = Rat.from(o); return new Rat(this.num * o.den + o.num * this.den, this.den * o.den); }
  sub(o) { o = Rat.from(o); return new Rat(this.num * o.den - o.num * this.den, this.den * o.den); }
  mul(o) { o = Rat.from(o); return new Rat(this.num * o.num, this.den * o.den); }
  div(o) { o = Rat.from(o); return new Rat(this.num * o.den, this.den * o.num); }
  neg() { return new Rat(-this.num, this.den); }
  cmp(o) { o = Rat.from(o); const d = this.num * o.den - o.num * this.den; return d < 0n ? -1 : d > 0n ? 1 : 0; }
  isZero() { return this.num === 0n; }
  isInt() { return this.den === 1n; }
  /** 0 の方へ切り捨てた整数 */
  trunc() { return this.num / this.den; }

  /** いちばん近い double（10 進で 40 桁にしてから読む） */
  toNumber() {
    if (this.num === 0n) return 0;
    const neg = this.num < 0n;
    const n = abs(this.num);
    // 有効数字 40 桁の 10 進：n / den = q × 10^k
    const digitsN = n.toString().length, digitsD = this.den.toString().length;
    const k = digitsN - digitsD - 40;
    const q = k >= 0 ? n / (this.den * 10n ** BigInt(k)) : (n * 10n ** BigInt(-k)) / this.den;
    const x = Number(`${q}e${k}`);
    return neg ? -x : x;
  }

  valueOf() { return this.toNumber(); }
  toString() { return String(this.toNumber()); }
}

export const isRat = (v) => v instanceof Rat;
