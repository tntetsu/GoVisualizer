/**
 * strconv.js — strconv の ParseInt・ParseFloat・ParseBool・FormatInt・FormatFloat の本体（本物の Go の strconv を写す）
 *
 * 文字列は Go の文字列（バイトの列。values.js）。エラーは { ok: false, why: 'syntax'|'range'|… } で返し、
 * 呼ぶ側（builtins.js）が本物と同じ文面の error の値にする。
 */
import { formatFloatV } from './fmt.js';

const lower = (c) => c | 0x20;   // 英字を小文字に（本物の lower と同じ）
const isDigit = (c) => c >= 48 && c <= 57;

/** 数の中の下線が正しい位置か（本物の underscoreOK：下線は数字か基数の前置きの後、数字の前） */
export function underscoreOK(s) {
  let saw = '^', i = 0;
  if (s.length >= 1 && (s[0] === '-' || s[0] === '+')) s = s.slice(1);
  let hex = false;
  if (s.length >= 2 && s[0] === '0' && 'box'.includes(String.fromCharCode(lower(s.charCodeAt(1))))) {
    i = 2;
    saw = '0';
    hex = lower(s.charCodeAt(1)) === 0x78;
  }
  for (; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (isDigit(c) || (hex && lower(c) >= 97 && lower(c) <= 102)) { saw = '0'; continue; }
    if (c === 95) {
      if (saw !== '0') return false;
      saw = '_';
      continue;
    }
    if (saw === '_') return false;
    saw = '!';
  }
  return saw !== '_';
}

/** strconv.ParseUint（ParseInt の符号を除いた部分）。→ { n: BigInt } か { why, n?, base?, bits? } */
export function parseUint(s, base, bitSize) {
  if (s === '') return { why: 'syntax' };
  const base0 = base === 0;
  const s0 = s;
  if (base === 0) {
    base = 10;
    if (s[0] === '0') {
      const c1 = s.length >= 3 ? lower(s.charCodeAt(1)) : 0;
      if (c1 === 0x62) { base = 2; s = s.slice(2); }
      else if (c1 === 0x6f) { base = 8; s = s.slice(2); }
      else if (c1 === 0x78) { base = 16; s = s.slice(2); }
      else { base = 8; s = s.slice(1); }
    }
  } else if (!(base >= 2 && base <= 36)) return { why: 'base', base };
  if (bitSize === 0) bitSize = 64;
  else if (bitSize < 0 || bitSize > 64) return { why: 'bitsize', bits: bitSize };
  const maxVal = (1n << BigInt(bitSize)) - 1n;
  const b = BigInt(base);
  let n = 0n, underscores = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    let d;
    if (c === 95 && base0) { underscores = true; continue; }
    if (isDigit(c)) d = c - 48;
    else if (lower(c) >= 97 && lower(c) <= 122) d = lower(c) - 97 + 10;
    else return { why: 'syntax' };
    if (d >= base) return { why: 'syntax' };
    n = n * b + BigInt(d);
    if (n > maxVal) return { why: 'range', n: maxVal };   // あふれたら、残りの文字は調べない（本物と同じ）
  }
  if (underscores && !underscoreOK(s0)) return { why: 'syntax' };
  return { n };
}

/** strconv.ParseInt。→ { n: BigInt, why? }（why があればエラー。n はそのときの値） */
export function parseInt(s, base, bitSize) {
  if (s === '') return { n: 0n, why: 'syntax' };
  let neg = false, t = s;
  if (s[0] === '+') t = s.slice(1);
  else if (s[0] === '-') { neg = true; t = s.slice(1); }
  const r = parseUint(t, base, bitSize);
  if (r.why && r.why !== 'range') return { ...r, n: 0n };
  const un = r.n;
  const bits = bitSize === 0 ? 64 : bitSize;
  const cutoff = 1n << BigInt(bits - 1);
  if (!neg && un >= cutoff) return { n: cutoff - 1n, why: 'range' };
  if (neg && un > cutoff) return { n: -cutoff, why: 'range' };
  return { n: neg ? -un : un };
}

/** strconv.ParseBool。→ true・false・null（構文の誤り） */
export function parseBool(s) {
  if (['1', 't', 'T', 'TRUE', 'true', 'True'].includes(s)) return true;
  if (['0', 'f', 'F', 'FALSE', 'false', 'False'].includes(s)) return false;
  return null;
}

/** inf・infinity・nan（大文字・小文字を区別しない。符号は inf にだけ付く）。→ [値, 読んだ長さ] か null */
function special(s) {
  if (s === '') return null;
  let sign = 1, nsign = 0, t = s;
  if (s[0] === '+' || s[0] === '-') { if (s[0] === '-') sign = -1; nsign = 1; t = s.slice(1); }
  const prefix = (word) => { let n = 0; while (n < t.length && n < word.length && lower(t.charCodeAt(n)) === word.charCodeAt(n)) n++; return n; };
  const c = t.length ? lower(t.charCodeAt(0)) : 0;
  if (nsign || c === 0x69) {
    let n = prefix('infinity');
    if (n > 3 && n < 8) n = 3;
    if (n === 3 || n === 8) return [sign * Infinity, nsign + n];
  } else if (c === 0x6e && prefix('nan') === 3) return [NaN, 3];
  return null;
}

/**
 * 本物の readFloat：符号・数字・小数点・指数を読む。→ { neg, hex, digits, dp, exp, i } か null（構文の誤り）。
 * 値は digits ×（10 か 16）^(dp − 桁数) × 2^exp（16 進）／ 10^exp（10 進）
 */
function readFloat(s) {
  let i = 0, neg = false, underscores = false;
  if (i >= s.length) return null;
  if (s[i] === '+') i++;
  else if (s[i] === '-') { neg = true; i++; }
  let hex = false;
  if (i + 2 < s.length && s[i] === '0' && lower(s.charCodeAt(i + 1)) === 0x78) { hex = true; i += 2; }
  let sawdot = false, sawdigits = false, digits = '', dp = 0;
  for (; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 95) { underscores = true; continue; }
    if (c === 46) { if (sawdot) break; sawdot = true; dp = digits.length; continue; }
    if (isDigit(c) || (hex && lower(c) >= 97 && lower(c) <= 102)) { sawdigits = true; digits += s[i]; continue; }
    break;
  }
  if (!sawdigits) return null;
  if (!sawdot) dp = digits.length;
  let exp = 0;
  if (i < s.length && lower(s.charCodeAt(i)) === (hex ? 0x70 : 0x65)) {
    i++;
    if (i >= s.length) return null;
    let esign = 1;
    if (s[i] === '+') i++;
    else if (s[i] === '-') { i++; esign = -1; }
    if (i >= s.length || !isDigit(s.charCodeAt(i))) return null;
    let e = 0;
    for (; i < s.length && (isDigit(s.charCodeAt(i)) || s[i] === '_'); i++) {
      if (s[i] === '_') { underscores = true; continue; }
      if (e < 10000) e = e * 10 + s.charCodeAt(i) - 48;
    }
    exp = e * esign;
  } else if (hex) return null;   // 16 進は p の指数が要る
  if (underscores && !underscoreOK(s.slice(0, i))) return null;
  return { neg, hex, digits, dp, exp, i };
}

/** m × 2^E を、仮数 prec ビット・いちばん小さい桁 2^emin の浮動小数点数に丸める（偶数への丸め） */
function roundBinary(m, E, prec, emin) {
  if (m === 0n) return 0;
  const L = m.toString(2).length;
  const top = L - 1 + E;
  let keep = prec;
  if (top - keep + 1 < emin) keep = top - emin + 1;
  const drop = L - keep;
  if (drop > 0) {
    const q = m >> BigInt(drop);
    const r = m - (q << BigInt(drop));
    const half = 1n << BigInt(drop - 1);
    m = r > half || (r === half && (q & 1n)) ? q + 1n : q;
    E += drop;
  }
  return Number(m) * 2 ** E;
}

const FLOAT32_MAX = 3.4028234663852886e38;

/**
 * 10 進の digits × 10^k を、float32 にちょうど 1 回だけ丸める（本物の ParseFloat(s, 32) と同じ）。
 * いったん float64 にしてから float32 にすると、丸めが 2 回になり、真ん中のすぐ上・すぐ下で本物と食い違う
 */
function decimalToFloat32(digits, k) {
  digits = digits.replace(/^0+/, '');
  if (!digits) return 0;
  const mag = digits.length + k;   // 値は 10^(mag-1) 以上 10^mag 未満
  if (mag > 40) return Infinity;
  if (mag < -46) return 0;
  const m = BigInt(digits);
  if (k >= 0) return clamp32(roundBinary(m * 10n ** BigInt(k), 0, 24, -149));
  // m / 10^-k を、仮数 24 ビットより 2 ビット以上多く取り出し、余りを最後のビット（sticky）に入れてから丸める
  const den = 10n ** BigInt(-k);
  let s = Math.max(151, 27 + den.toString(2).length - m.toString(2).length);   // 商が 26 ビット以上・2^-151 の桁まで
  const num = m << BigInt(s);
  let q = num / den;
  if (num % den !== 0n) q = (q << 1n) | 1n, s++;
  return clamp32(roundBinary(q, -s, 24, -149));
}

/** float32 の最大を超えたら +Inf（丸めた結果が 2^128 になったとき） */
const clamp32 = (f) => (f > FLOAT32_MAX ? Infinity : f);

/** strconv.ParseFloat。→ { f, why? } */
export function parseFloat(s, bitSize) {
  const sp = special(s);
  if (sp) return sp[1] === s.length ? { f: sp[0] } : { f: 0, why: 'syntax' };
  const r = readFloat(s);
  if (!r || r.i !== s.length) return { f: 0, why: 'syntax' };
  const f32 = bitSize === 32;
  let f;
  if (r.hex) {
    const m = BigInt(`0x${r.digits}`);
    f = f32 ? roundBinary(m, 4 * (r.dp - r.digits.length) + r.exp, 24, -149) : roundBinary(m, 4 * (r.dp - r.digits.length) + r.exp, 53, -1074);
    if (f32 && f > FLOAT32_MAX) f = Infinity;
  } else if (f32) {
    f = decimalToFloat32(r.digits, r.dp - r.digits.length + r.exp);
  } else {
    f = Number(`${r.digits}e${r.dp - r.digits.length + r.exp}`);
  }
  if (r.neg) f = -f;
  return Number.isFinite(f) ? { f } : { f, why: 'range' };
}

// ── FormatFloat ────────────────────────────────────────────────────────────────

/** 浮動小数点数のビット → { neg, mant: BigInt, exp, mantbits }（本物の genericFtoa の取り出し方） */
function floatParts(x, bitSize) {
  const dv = new DataView(new ArrayBuffer(8));
  let bits, mantbits, expbits, bias;
  if (bitSize === 32) { dv.setFloat32(0, x); bits = BigInt(dv.getUint32(0)); mantbits = 23; expbits = 8; bias = -127; }
  else { dv.setFloat64(0, x); bits = dv.getBigUint64(0); mantbits = 52; expbits = 11; bias = -1023; }
  const neg = (bits >> BigInt(expbits + mantbits)) !== 0n;
  let exp = Number((bits >> BigInt(mantbits)) & ((1n << BigInt(expbits)) - 1n));
  let mant = bits & ((1n << BigInt(mantbits)) - 1n);
  if (exp === 0) exp++;
  else mant |= 1n << BigInt(mantbits);
  return { neg, mant, exp: exp + bias, mantbits };
}

/** %b：-ddddp±ddd（仮数の整数と 2 の指数） */
function fmtB({ neg, mant, exp, mantbits }) {
  const e = exp - mantbits;
  return `${neg ? '-' : ''}${mant}p${e >= 0 ? '+' : ''}${e}`;
}

const M64 = (1n << 64n) - 1n;

/** %x・%X：-0x1.yyyyp±dd（16 進の浮動小数点数。本物の fmtX を 64 ビットの折り返しごと写す） */
function fmtX(prec, verb, { neg, mant, exp, mantbits }) {
  if (mant === 0n) exp = 0;
  mant = (mant << BigInt(60 - mantbits)) & M64;
  while (mant !== 0n && (mant & (1n << 60n)) === 0n) { mant = (mant << 1n) & M64; exp--; }
  if (prec >= 0 && prec < 15) {
    const shift = BigInt(prec * 4);
    const extra = (mant << shift) & ((1n << 60n) - 1n);
    mant >>= 60n - shift;
    if ((extra | (mant & 1n)) > (1n << 59n)) mant++;
    mant = (mant << (60n - shift)) & M64;
    if (mant & (1n << 61n)) { mant >>= 1n; exp++; }
  }
  const hex = verb === 'X' ? '0123456789ABCDEF' : '0123456789abcdef';
  let out = `${neg ? '-' : ''}0${verb}${(mant >> 60n) & 1n}`;
  mant = (mant << 4n) & M64;
  if (prec < 0 && mant !== 0n) {
    out += '.';
    while (mant !== 0n) { out += hex[Number((mant >> 60n) & 15n)]; mant = (mant << 4n) & M64; }
  } else if (prec > 0) {
    out += '.';
    for (let k = 0; k < prec; k++) { out += hex[Number((mant >> 60n) & 15n)]; mant = (mant << 4n) & M64; }
  }
  out += verb === 'X' ? 'P' : 'p';
  out += exp < 0 ? '-' : '+';
  return out + String(Math.abs(exp)).padStart(2, '0');
}

/** strconv.FormatFloat(x, fmt, prec, bitSize) */
export function formatFloat(x, verb, prec, bitSize) {
  const bits = bitSize === 32 ? 32 : 64;
  if (bits === 32) x = Math.fround(x);
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return '+Inf';
  if (x === -Infinity) return '-Inf';
  if (verb === 'b') return fmtB(floatParts(x, bits));
  if (verb === 'x' || verb === 'X') return fmtX(prec, verb, floatParts(x, bits));
  if ('eEfgG'.includes(verb) && verb.length === 1) return formatFloatV(x, bits, verb, prec);
  return `%${verb}`;
}
