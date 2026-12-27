/**
 * values.js — Go の値の持ち方（ADR-002）
 *
 * - 整数：JS の number（±2^53 の内側）か BigInt（外側）。どちらで持つかは値で決まる（正規形）ので、=== で比べられる
 * - 小数：JS の number（float32 は Math.fround で丸める）
 * - 文字列：**バイトの列**を 1 文字 1 バイトの JS の文字列で持つ（len("あ") は 3、s[i] はバイト、比べるのもバイトの順）。
 *   画面に出すときに UTF-8 として読む（decodeString）
 * - bool：JS の boolean。nil（ポインタ・スライス・map・関数・インターフェース）：null
 * - 配列：JS の配列に __g（箱の番号と型）を付けたもの。構造体：{ __type__: 'GoStruct', __g, fields }
 * - スライス：{ __type__: 'GoSlice', __g, array（元の配列）, offset, len, cap }
 * - map：{ __type__: 'GoMap', __g, items: [{ k, v }] }（入れた順。探すための表は列挙しないプロパティ）
 * - ポインタ：{ __type__: 'GoPtr', target, key }（配列・構造体の箱そのもの（key は null）、その要素・フィールド）か、
 *   { __type__: 'GoPtr', scope, name, frameId }（配列・構造体でない変数）
 * - インターフェースの値：{ __type__: 'GoIface', t（動的な型）, v }
 * - 関数の値：{ __type__: 'JSFunction', name, params, … }（画面が関数と見なす形。不変なので複製しない）
 */
import { under, isAggregate, isArray, isStruct, T, typeString } from './types.js';
import { noteHeapWrite } from 'js-interpreter/core';

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** 箱の番号（実行ごとに 0 から。createRuntime が戻す） */
let nextId = 1;
export function resetIds() { nextId = 1; }
export const newId = () => nextId++;

// ── 整数 ───────────────────────────────────────────────────────────────────────

/** BigInt を正規形（安全な範囲なら number）に */
export function norm(b) {
  if (typeof b !== 'bigint') return b;
  return b >= -MAX_SAFE && b <= MAX_SAFE ? Number(b) : b;
}

/** 数学的な整数 n（number か BigInt）を型 t の幅に折り返す（Go の整数のあふれは折り返し。パニックしない） */
export function wrapInt(n, t) {
  const u = under(t);
  const bits = u.bits, signed = u.signed;
  if (typeof n === 'number' && Number.isSafeInteger(n)) {
    if (bits === 64) { if (signed || n >= 0) return n; }
    else if (bits === 32) return signed ? n | 0 : n >>> 0;
    else {
      const sh = 32 - bits;
      return signed ? (n << sh) >> sh : n & ((1 << bits) - 1);
    }
  }
  const b = typeof n === 'bigint' ? n : BigInt(n);
  return norm(signed ? BigInt.asIntN(bits, b) : BigInt.asUintN(bits, b));
}

const big = (x) => (typeof x === 'bigint' ? x : BigInt(x));
const small = (x) => typeof x === 'number' && x >= -2147483648 && x <= 2147483647;

/** 整数の 2 項演算（x・y は型 t の値）。0 での割り算は呼ぶ側が調べる */
export function intArith(op, x, y, t) {
  if (typeof x === 'number' && typeof y === 'number') {
    switch (op) {
      case '+': case '-': case '*': {
        const r = op === '+' ? x + y : op === '-' ? x - y : x * y;
        if (Number.isSafeInteger(r)) return wrapInt(r, t);
        break;
      }
      case '/': if (small(x) && small(y)) return wrapInt(Math.trunc(x / y), t); break;
      case '%': return wrapInt(x % y, t);
      case '&': case '|': case '^': case '&^':
        if (small(x) && small(y)) return wrapInt(op === '&' ? x & y : op === '|' ? x | y : op === '^' ? x ^ y : x & ~y, t);
        break;
    }
  }
  const a = big(x), b = big(y);
  let r;
  switch (op) {
    case '+': r = a + b; break;
    case '-': r = a - b; break;
    case '*': r = a * b; break;
    case '/': r = a / b; break;
    case '%': r = a % b; break;
    case '&': r = a & b; break;
    case '|': r = a | b; break;
    case '^': r = a ^ b; break;
    case '&^': r = a & ~b; break;
  }
  return wrapInt(r, t);
}

/** シフト（count は 0 以上。幅以上なら 0 か符号で埋まる） */
export function intShift(op, x, count, t) {
  const u = under(t);
  const c = BigInt(count);
  if (op === '<<') return wrapInt(c >= BigInt(u.bits) ? 0n : big(x) << c, t);
  return wrapInt(big(x) >> (c >= 128n ? 128n : c), t);
}

/** ^x（ビットの反転） */
export const intNot = (x, t) => wrapInt(~big(x), t);

// ── 文字列（バイトの列） ────────────────────────────────────────────────────────

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

/** JS の文字列（UTF-16）→ Go の文字列（UTF-8 のバイトを 1 文字ずつ） */
export function encodeString(s) {
  let out = '';
  for (const b of enc.encode(s)) out += String.fromCharCode(b);
  return out;
}

/** Go の文字列 → JS の文字列（画面・出力の表示に） */
export function decodeString(s) {
  return dec.decode(stringBytes(s));
}

export function stringBytes(s) {
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

/** ルーン（コードポイント）を UTF-8 の文字列に（不正な値は U+FFFD） */
export function runeToString(r) {
  const n = Number(r);
  const cp = n < 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) ? 0xfffd : n;
  return encodeString(String.fromCodePoint(cp));
}

/**
 * 文字列の i バイト目から 1 つのルーンを読む（for range と同じ。不正なバイトは U+FFFD で 1 バイト進む）
 * @returns {[number, number]} [ルーン, バイト数]
 */
export function decodeRune(s, i) {
  const b0 = s.charCodeAt(i);
  if (b0 < 0x80) return [b0, 1];
  const need = b0 >= 0xf0 && b0 < 0xf5 ? 4 : b0 >= 0xe0 ? 3 : b0 >= 0xc2 ? 2 : 0;
  if (need === 0 || i + need > s.length) return [0xfffd, 1];
  let cp = b0 & (0xff >> (need + 1));
  for (let k = 1; k < need; k++) {
    const b = s.charCodeAt(i + k);
    if ((b & 0xc0) !== 0x80) return [0xfffd, 1];
    cp = (cp << 6) | (b & 0x3f);
  }
  if ((need === 3 && (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff))) || (need === 4 && (cp < 0x10000 || cp > 0x10ffff))) return [0xfffd, 1];
  return [cp, need];
}

/** 文字列のルーンの列 */
export function stringRunes(s) {
  const out = [];
  for (let i = 0; i < s.length;) {
    const [r, n] = decodeRune(s, i);
    out.push(r);
    i += n;
  }
  return out;
}

// ── 箱（配列・構造体・map） ─────────────────────────────────────────────────────

/** 型 t のゼロ値 */
export function zeroValue(t) {
  const u = under(t);
  switch (u.kind) {
    case 'basic':
      if (u.cls === 'int' || u.cls === 'float') return 0;
      if (u.cls === 'string') return '';
      if (u.cls === 'bool') return false;
      break;
    case 'array': return makeArray(t);
    case 'struct': return makeStruct(t);
  }
  return null;
}

/** 配列の箱（elems を省けばゼロ値で埋める） */
export function makeArray(t, elems = null) {
  const u = under(t);
  const a = elems ?? Array.from({ length: u.len }, () => zeroValue(u.elem));
  a.__g = { id: newId(), type: t };
  return a;
}

export function makeStruct(t, fields = null) {
  const u = under(t);
  const f = {};
  for (const fd of u.fields) f[fd.name] = fields && fd.name in fields ? fields[fd.name] : zeroValue(fd.type);
  return { __type__: 'GoStruct', __g: { id: newId(), type: t }, fields: f };
}

export const isGoArray = (v) => Array.isArray(v) && !!v.__g;
export const isGoStruct = (v) => v?.__type__ === 'GoStruct';
export const isGoSlice = (v) => v?.__type__ === 'GoSlice';
export const isGoMap = (v) => v?.__type__ === 'GoMap';
export const isGoPtr = (v) => v?.__type__ === 'GoPtr';
export const isGoIface = (v) => v?.__type__ === 'GoIface';
export const isGoFunc = (v) => v?.__type__ === 'JSFunction';
export const isGoChan = (v) => v?.__type__ === 'GoChan';

/** 値を写す（配列・構造体は中身ごと新しい箱に。ほかはそのまま。Go の代入・引数渡しの値の意味） */
export function copyValue(v) {
  if (isGoArray(v)) {
    const a = v.map(copyValue);
    a.__g = { id: newId(), type: v.__g.type };
    return a;
  }
  if (isGoStruct(v)) {
    const f = {};
    for (const k of Object.keys(v.fields)) f[k] = copyValue(v.fields[k]);
    return { __type__: 'GoStruct', __g: { id: newId(), type: v.__g.type }, fields: f };
  }
  return v;
}

/** 配列・構造体の箱 dst に src の中身を写す（変数の箱はそのまま。指しているポインタが変わらないように） */
export function assignInPlace(dst, src) {
  noteHeapWrite();
  if (isGoArray(dst)) {
    for (let i = 0; i < dst.length; i++) {
      if (isGoArray(dst[i]) || isGoStruct(dst[i])) assignInPlace(dst[i], src[i]);
      else dst[i] = src[i];
    }
    return;
  }
  for (const k of Object.keys(dst.fields)) {
    const d = dst.fields[k];
    if (isGoArray(d) || isGoStruct(d)) assignInPlace(d, src.fields[k]);
    else dst.fields[k] = src.fields[k];
  }
}

/**
 * 配列（スライスの元の配列）の要素 i に v を入れる。構造体・配列の要素は、箱はそのままで中身を写す（s[i] = v と同じ。
 * &s[i] を持つポインタから、copy・clear・append・slices.Insert などの書き込みが見えるように）。v は写したもの
 */
export function storeElem(arr, i, v) {
  const box = arr[i];
  if (isGoArray(box) || isGoStruct(box)) assignInPlace(box, v);
  else arr[i] = v;
}

// ── スライス ───────────────────────────────────────────────────────────────────

export function makeSlice(t, array, offset, len, cap) {
  return { __type__: 'GoSlice', __g: { type: t }, array, offset, len, cap };
}

/** スライスの要素の列（表示・fmt 用） */
export function sliceElems(s) {
  return s ? s.array.slice(s.offset, s.offset + s.len) : [];
}

// ── チャネル ─────────────────────────────────────────────────────────────────────

/** make(chan T, cap) のチャネル（buf：バッファの値。closed：閉じたか。送受信は P7-002） */
export function makeChan(t, cap = 0) {
  const c = { __type__: 'GoChan', __g: { id: newId(), type: t }, cap, buf: [], closed: false };
  // 待っているゴルーチンの列（受け手・送り手）。記録の写しには入れない（列挙しない）
  Object.defineProperty(c, 'recvq', { value: [], enumerable: false });
  Object.defineProperty(c, 'sendq', { value: [], enumerable: false });
  // バッファの各値を、どの流れがどの時点で送ったか（buf と同じ並び。送信から受信への矢印。台帳 XR-027）
  Object.defineProperty(c, 'bufFrom', { value: [], enumerable: false });
  return c;
}

// ── map ────────────────────────────────────────────────────────────────────────

export function makeMap(t) {
  const m = { __type__: 'GoMap', __g: { id: newId(), type: t }, items: [] };
  Object.defineProperty(m, 'index', { value: new Map(), enumerable: false, writable: true });
  return m;
}

/** map のキーを探すための文字列（同じ値なら同じ文字列。インターフェースのキーは動的な型も含める） */
export function mapKey(k) {
  if (k === null) return 'n';
  switch (typeof k) {
    case 'number': return Object.is(k, -0) ? 'd0' : `d${k}`;   // -0 と 0 は同じキー（== が真）
    case 'bigint': return `d${k}`;
    case 'string': return `s${k}`;
    case 'boolean': return k ? 'T' : 'F';
  }
  if (isGoIface(k)) return `i${typeString(k.t, true)}:${mapKey(k.v)}`;
  if (isGoArray(k)) return `a[${k.map(mapKey).join(',')}]`;
  if (isGoStruct(k)) return `r{${Object.values(k.fields).map(mapKey).join(',')}}`;
  if (isGoPtr(k)) return `p${ptrIdentity(k)}`;
  return `?${String(k)}`;
}

const ptrIds = new WeakMap();
let nextPtrId = 1;
/** ポインタの指す場所の識別（同じ場所なら同じ文字列） */
export function ptrIdentity(p) {
  const holder = p.scope ?? p.target;
  if (!ptrIds.has(holder)) ptrIds.set(holder, nextPtrId++);
  return `${ptrIds.get(holder)}:${p.name ?? p.key ?? ''}`;
}

export function mapGet(m, k) {
  if (!m) return undefined;
  const i = m.index.get(mapKey(k));
  return i === undefined ? undefined : m.items[i].v;
}

export function mapSet(m, k, v) {
  noteHeapWrite();
  const key = mapKey(k);
  const i = m.index.get(key);
  if (i !== undefined) { m.items[i].v = v; return; }
  m.index.set(key, m.items.length);
  m.items.push({ k, v });
}

export function mapDelete(m, k) {
  if (!m) return;
  const key = mapKey(k);
  const i = m.index.get(key);
  if (i === undefined) return;
  noteHeapWrite();
  m.items.splice(i, 1);
  m.index = new Map(m.items.map((it, j) => [mapKey(it.k), j]));
}

// ── ポインタ ───────────────────────────────────────────────────────────────────

/** 配列・構造体の箱そのもの、その要素・フィールドを指すポインタ */
export const ptrTo = (target, key = null) => ({ __type__: 'GoPtr', target, key });

/** 配列・構造体でない変数を指すポインタ（frameId は画面が矢印の先の変数を探すのに使う） */
export const ptrToVar = (scope, name) => ({ __type__: 'GoPtr', scope, name, frameId: scope.frame?.callId ?? null });

export function ptrLoad(p) {
  if (p.scope) return p.scope.bindings.get(p.name);
  if (p.key === null) return p.target;
  return isGoStruct(p.target) ? p.target.fields[p.key] : p.target[p.key];
}

export function ptrStore(p, v) {
  if (p.key === null && !p.scope) { assignInPlace(p.target, v); return; }
  const cur = ptrLoad(p);
  if (isGoArray(cur) || isGoStruct(cur)) { assignInPlace(cur, v); return; }
  if (p.scope) { p.scope.bindings.set(p.name, v); return; }   // スコープへの書き込みは TrackedMap が数える
  noteHeapWrite();
  if (isGoStruct(p.target)) p.target.fields[p.key] = v;
  else p.target[p.key] = v;
}

/** 2 つのポインタが同じ場所を指すか */
export function samePtr(a, b) {
  if (a === null || b === null) return a === b;
  if (a.scope || b.scope) return a.scope === b.scope && a.name === b.name;
  return a.target === b.target && a.key === b.key;
}

// ── インターフェース ────────────────────────────────────────────────────────────

/** 動的な型 t の値 v をインターフェースの値に（nil のインターフェースは null。インターフェースの値はそのまま） */
export function box(v, t) {
  if (isGoIface(v)) return v;
  return { __type__: 'GoIface', t, v };
}

/** 値どうしの == （型が同じ値。インターフェースは動的な型と値） */
export function valuesEqual(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return a === b;   // NaN は等しくない
  if (a === null || b === null) return false;
  if (isGoIface(a) && isGoIface(b)) return sameDynType(a.t, b.t) && valuesEqual(a.v, b.v);
  if (isGoIface(a) || isGoIface(b)) return false;
  if (isGoPtr(a) && isGoPtr(b)) return samePtr(a, b);
  if (isGoChan(a) && isGoChan(b)) return a.__g.id === b.__g.id;
  if (isGoArray(a)) return a.every((x, i) => valuesEqual(x, b[i]));
  if (isGoStruct(a)) return Object.keys(a.fields).every(k => valuesEqual(a.fields[k], b.fields[k]));
  if (a.__type__ === 'GoError' && b.__type__ === 'GoError') return a === b;
  return false;
}

const sameDynType = (a, b) => a === b || typeString(a, true) === typeString(b, true);

export { T, isAggregate, isArray, isStruct };
