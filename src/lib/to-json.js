/**
 * to-json.js — トレースの値を、JSON にできる決まった形にする（ADR-012 決定 5・6）
 *
 * トレースの値はエンジンの内部の表現（GoSlice・GoIface・GoPtr・印 __g つきの配列、文字列はバイトの列。ADR-002）のままで、
 * それは約束しない。利用者は toJSON・repr・typeName を通して値を読む。ここで作る形は約束する（変えたら MINOR を上げる）。
 *
 * - 箱（配列・構造体・map・チャネル・new(T) の箱）には、エンジンの箱の番号を id として書く。実行を通して同じ番号なので、
 *   イベントをまたいで同じ箱を追える（スライスがどの元の配列を共有しているか）。同じイベントの中で 2 度目からは { type: 'ref', id }
 * - int と float64、byte・rune と int は値では区別しない（型はイベントの types・class・dynamicType で）
 * - toJSON・repr は利用者のコード（String()・Error()）を呼ばない
 * - 画面の言語プロファイル（src/lang/）は読み込まない（BigInt.prototype を書き換えるため。ADR-012 決定 9）
 */
import { typeString, under, arrayOf, pointerTo, sliceOf, T, ERROR_STRING } from '../engine/types.js';
import { isGoArray, isGoStruct, isGoSlice, isGoMap, isGoPtr, isGoIface, isGoFunc, isGoChan, stringBytes, decodeString } from '../engine/values.js';
import { formatValue } from '../engine/fmt.js';

const isError = (v) => v?.__type__ === 'GoError';
const isTuple = (v) => v?.__type__ === 'GoTuple';
const isBox = (v) => isGoArray(v) || isGoStruct(v) || isGoMap(v) || isGoChan(v);
const ts = (t) => (t ? typeString(t) : null);

/** 数でない float（NaN・+Inf・-Inf）。JSON の数にできないので、Go の書き方の文字列で書く */
const nonFinite = (x) => ({ type: 'float', value: Number.isNaN(x) ? 'NaN' : x > 0 ? '+Inf' : '-Inf' });

const utf8 = new TextDecoder('utf-8', { fatal: true });
/** Go の文字列（バイトの列）：正しい UTF-8 なら JS の文字列、正しくなければ { type: 'string', bytes } */
function stringJSON(s) {
  const bytes = stringBytes(s);
  try {
    return utf8.decode(bytes);
  } catch {
    return { type: 'string', bytes: [...bytes] };
  }
}

/** 箱の置き場所（ADR-011 でスタックに置く元の配列は stack、スライスの元の配列・&T{}・new(T) の箱は heap。変数そのものの箱は書かない） */
function regionOf(g) {
  if (g.stack) return 'stack';
  if (g.backing || g.heap || g.cell) return 'heap';
  return null;
}

/** ポインタの指す先の型（箱そのもの・配列の要素・構造体のフィールド・変数） */
function pointeeType(p, globalTypes) {
  if (p.scope) {
    const table = p.scope.frame?.varTypes ?? globalTypes ?? {};
    return table[p.name] ?? null;
  }
  const t = p.target?.__g?.type;
  if (!t) return null;
  if (p.key === null) return ts(t);
  const u = under(t);
  if (typeof p.key === 'number') return ts(u?.elem);
  return ts(u?.fields?.find(f => f.name === p.key)?.type);
}

/**
 * 値を JSON の形にする道具を作る。同じ道具で書いた値の中で、同じ箱の 2 度目からは { type: 'ref', id } にする
 * （traceToJSON はイベントごとに 1 つ作る）
 * @param {{ globalTypes?: object }} [options] globalTypes：パッケージの変数の宣言の型（変数を指すポインタの to に使う）
 */
export function createEncoder({ globalTypes = null } = {}) {
  const done = new Set();   // 書いた箱の番号
  const encode = (v) => {
    if (v === undefined || v === null) return null;
    switch (typeof v) {
      case 'boolean': return v;
      case 'number': return Number.isFinite(v) ? v : nonFinite(v);
      case 'bigint': return { type: 'int', value: String(v) };
      case 'string': return stringJSON(v);
      // エンジンの中の JS の関数は出さない（名前だけ）
      case 'function': return { type: 'function', name: v.name || null };
    }
    if (isGoIface(v)) return { type: 'interface', dynamicType: ts(v.t), value: encode(v.v) };
    if (isError(v)) {
      const out = { type: 'error', message: decodeString(v.msg) };
      if ('wrapped' in v) out.wrapped = encode(v.wrapped);
      if ('wrappedList' in v) out.wrapped = v.wrappedList.map(encode);
      return out;
    }
    if (isGoFunc(v)) return { type: 'function', name: v.name ?? null };
    if (isTuple(v)) return { type: 'tuple', items: v.values.map(encode) };
    if (isGoSlice(v)) {
      return { type: 'slice', class: ts(v.__g?.type), len: v.len, cap: v.cap, offset: v.offset, array: encode(v.array) };
    }
    if (isGoPtr(v)) return pointer(v);
    if (isBox(v)) return box(v);
    return { type: 'unknown' };
  };

  /** 箱。番号を持つ箱は、同じイベントの 2 度目から ref */
  const box = (v) => {
    const g = v.__g ?? {};
    const id = g.id ?? null;
    if (id !== null) {
      if (done.has(id)) return { type: 'ref', id };
      done.add(id);
    }
    const head = (type, cls = ts(g.type)) => {
      const out = { type, class: cls };
      if (id !== null) out.id = id;
      const region = regionOf(g);
      if (region) out.region = region;
      return out;
    };
    if (isGoMap(v)) return { ...head('map'), entries: v.items.map(it => [encode(it.k), encode(it.v)]) };
    if (isGoChan(v)) {
      return {
        ...head('chan'), cap: v.cap, buffer: v.buf.map(encode), closed: !!v.closed,
        recvWaiting: [...(v.recvWait ?? [])], sendWaiting: [...(v.sendWait ?? [])],
      };
    }
    if (isGoStruct(v)) return { ...head('struct'), attrs: Object.fromEntries(Object.entries(v.fields).map(([k, x]) => [k, encode(x)])) };
    // new(int) などの箱（エンジンは長さ 1 の配列で持つ）
    if (g.cell) return { ...head('cell', ts(under(g.type)?.elem)), value: encode(v[0]) };
    return { ...head('array'), items: Array.from(v, encode) };
  };

  /** ポインタ：指す箱（target）と、箱の中の位置の Go の書き方（path）。配列・構造体でない変数を指すものは variable・frame */
  const pointer = (p) => {
    const to = pointeeType(p, globalTypes);
    if (p.scope) return { type: 'pointer', to, variable: p.name, frame: p.frameId ?? null };
    // new(int) の箱を指すポインタは、箱そのものを指す（path は ''）
    const cell = p.target?.__g?.cell;
    const path = p.key === null || cell ? '' : typeof p.key === 'number' ? `[${p.key}]` : `.${p.key}`;
    return { type: 'pointer', to, target: encode(p.target), path };
  };
  return encode;
}

/**
 * トレースの値を、JSON にできる決まった形にする（docs/library.md の「値の JSON の形」）。利用者のコードを呼ばない
 * @param {*} value トレースの値（イベントの env・value・callStack の args）
 * @returns {*}
 */
export function toJSON(value) {
  return createEncoder()(value);
}

// ── repr・typeName ──────────────────────────────────────────────────────────────

/**
 * 値の型（値が型を持つもの）。数・文字列・bool・nil は値だけでは決まらないので null
 * （ポインタは、指す先から作る。変数を指すものは宣言の型から）
 */
function typeOfValue(v) {
  if (isGoIface(v)) return v.t;
  if (isError(v)) return ERROR_STRING;
  if (isGoSlice(v) || isBox(v)) return v.__g?.type ?? null;
  return null;
}

/** 値の型の名前（%T と同じ書き方。ただし自分で宣言した型に main. を付けない。ADR-012 決定 5・6） */
export function typeName(value) {
  if (value === null || value === undefined) return null;
  if (isGoIface(value)) return ts(value.t);
  if (isError(value)) return ts(ERROR_STRING);
  if (isGoFunc(value)) return 'func';
  if (isTuple(value)) return null;
  if (isGoPtr(value)) {
    const to = pointeeType(value, null);
    return to ? `*${to}` : null;
  }
  const t = typeOfValue(value);
  if (!t) return null;
  // new(int) の箱は int の箱
  if (value.__g?.cell) return ts(under(t)?.elem);
  return ts(t);
}

/** 型の分からない値に、%v で書くための仮の型を付ける（数・文字列・bool） */
function guessType(v) {
  switch (typeof v) {
    case 'boolean': return T.bool;
    case 'string': return T.string;
    case 'bigint': return T.int;
    case 'number': return Number.isInteger(v) && !Object.is(v, -0) ? T.int : T.float64;
  }
  return null;   // 数・文字列・bool のほかには呼ばない
}

/** ポインタの型（%v で &{1 2} と書くため。箱そのものを指すときだけ分かる） */
function pointerType(p) {
  if (p.scope || p.key !== null) return null;
  const t = p.target?.__g?.type;
  return t ? pointerTo(t) : null;
}

/** 利用者のメソッドを呼ばない fmt の文脈（Error()・String() を呼ばない） */
const NO_METHODS = { callMethod: () => undefined };

/**
 * 値の Go の %v の書き方（[1 2 3]・map[a:1]・{1 2}・&{1 2}・<nil>・boom）。利用者の String()・Error() は呼ばない
 * @param {*} value
 * @returns {string}
 */
export function repr(value) {
  if (value === undefined) return '';
  if (value === null) return '<nil>';
  if (isTuple(value)) return `(${value.values.map(repr).join(', ')})`;
  if (isError(value)) return decodeString(value.msg);
  if (isGoFunc(value)) return value.name ?? 'func';
  if (typeof value === 'function') return value.name;
  let v = value, t;
  if (isGoIface(v)) ({ v, t } = v);
  else if (isGoPtr(v)) t = pointerType(v);
  else if (isGoSlice(v)) t = v.__g?.type ?? sliceOf(T.int);
  else if (isBox(v)) t = v.__g?.cell ? arrayOf(under(v.__g.type).elem, 1) : v.__g?.type;
  else t = guessType(v);
  if (isError(v)) return decodeString(v.msg);
  if (isGoPtr(v) && !t) return '0xc000010000';
  if (!t) return '?';
  return decodeString(formatValue(v, t, 'v', {}, NO_METHODS));
}
