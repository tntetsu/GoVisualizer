/**
 * floatfmt.js — 小数を正確に 10 進に直す（CppVisualizer の src/engine/format.js から写した）
 *
 * double の値をそのまま（2 進の値を正確に）10 進に直し、偶数への丸めで桁をそろえる。Go の strconv も同じ丸め
 * （0.125 を %.2f にすると 0.12）。JS の toFixed は丸めの規則が違うので使わない。
 */
/** double を m × 2^e（m は 0 以上の BigInt）に分ける */
function decompose(x) {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, x);
  const hi = dv.getUint32(0), lo = dv.getUint32(4);
  const exp = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e;
  if (exp === 0) e = -1074;
  else { m |= 1n << 52n; e = exp - 1075; }
  return { m, e };
}

const pow10 = (n) => 10n ** BigInt(n);

/** num / den を、偶数への丸めで整数にする */
function roundDiv(num, den) {
  let q = num / den;
  const r = num % den;
  if (2n * r > den || (2n * r === den && (q & 1n))) q += 1n;
  return q;
}

/** |x| × 10^k を偶数への丸めで整数にする（k は負でもよい） */
function scaled(x, k) {
  const { m, e } = decompose(Math.abs(x));
  let num = m, den = 1n;
  if (e >= 0) num <<= BigInt(e); else den <<= BigInt(-e);
  if (k >= 0) num *= pow10(k); else den *= pow10(-k);
  return roundDiv(num, den);
}

/** |x| を小数点以下 p 桁で（符号なし） */
export function fixedDigits(x, p) {
  const s = scaled(x, p).toString().padStart(p + 1, '0');
  return p === 0 ? s : `${s.slice(0, -p)}.${s.slice(-p)}`;
}

/** |x| を指数の形で、仮数の小数点以下 p 桁に：{ digits: 'd.ddd', exp } */
export function expParts(x, p) {
  if (x === 0) return { digits: p ? `0.${'0'.repeat(p)}` : '0', exp: 0 };
  let k = Math.floor(Math.log10(Math.abs(x)));
  for (let tries = 0; tries < 4; tries++) {
    const q = scaled(x, p - k);
    if (q >= pow10(p + 1)) { k += 1; continue; }
    if (q < pow10(p)) { k -= 1; continue; }
    const s = q.toString();
    return { digits: p ? `${s[0]}.${s.slice(1)}` : s, exp: k };
  }
  throw new Error('expParts: 桁が決まりません');
}

export const expText = (k) => `e${k < 0 ? '-' : '+'}${String(Math.abs(k)).padStart(2, '0')}`;


/**
 * いちばん短い 10 進の桁（読み戻すと同じ値になる最短の桁。Go の strconv の shortest と同じ）。
 * bits が 32 なら float32 として最短。
 * @returns {{ digits: string, dp: number }} digits は先頭が 0 でない数字の列、dp は小数点の位置（0.0123 なら digits '123'、dp -1）
 */
export function shortestDigits(x, bits = 64) {
  x = Math.abs(x);
  if (x === 0) return { digits: '0', dp: 1 };
  let s;
  if (bits === 32) {
    for (let p = 1; p <= 9; p++) {
      const t = x.toExponential(p - 1);
      if (Math.fround(Number(t)) === x) { s = t; break; }
    }
  } else s = x.toExponential();
  const [mant, e] = s.split('e');
  const digits = mant.replace('.', '').replace(/0+$/, '') || '0';
  return { digits, dp: Number(e) + 1 };
}

/** 桁の列を、小数点以下 frac 桁の固定の形に（桁が足りなければ 0 を足す） */
export function placeDigits(digits, dp, frac) {
  let intPart, fracPart;
  if (dp <= 0) { intPart = '0'; fracPart = '0'.repeat(-dp) + digits; }
  else if (dp >= digits.length) { intPart = digits + '0'.repeat(dp - digits.length); fracPart = ''; }
  else { intPart = digits.slice(0, dp); fracPart = digits.slice(dp); }
  fracPart = fracPart.padEnd(frac, '0').slice(0, Math.max(frac, 0));
  return frac > 0 ? `${intPart}.${fracPart}` : intPart;
}
