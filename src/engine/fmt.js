/**
 * fmt.js — Go の fmt の書式（Println・Printf・Sprint など。本物と同じ文字列にする）
 *
 * 値は「型と値」の組で受け取る（インターフェースに入れた値は動的な型で）。文字列はバイトの列（values.js）。
 * 返す文字列もバイトの列。
 *
 * Error()・String() のメソッドを持つ値は、本物と同じくそのメソッドを呼んで書く（ctx.callMethod）。
 * ポインタのアドレス（%p・入れ子のポインタ）は本物と同じにできないので、形だけ（0xc000010000 から）にする。
 */
import { under, isIface, typeString, T, isInteger, ERROR_STRING, promotedMethod } from './types.js';
import {
  isGoIface, isGoSlice, isGoMap, isGoPtr, isGoArray, isGoStruct, sliceElems, ptrLoad, decodeRune, encodeString, runeToString,
  stringRunes, ptrIdentity,
} from './values.js';
import { fixedDigits, expParts, expText, shortestDigits, placeDigits } from './floatfmt.js';

const ASCII = (s) => encodeString(s);

// ── 数 ─────────────────────────────────────────────────────────────────────────

/** 小数を %v（いちばん短い %g、指数が -4 未満か 21 以上で指数の形）で */
export function formatFloatV(x, bits = 64, verb = 'g', prec = -1) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return '+Inf';
  if (x === -Infinity) return '-Inf';
  const neg = x < 0 || Object.is(x, -0);
  return (neg ? '-' : '') + floatBody(Math.abs(x), bits, verb, prec);
}

/** strconv.FormatFloat の本体（符号なし） */
function floatBody(x, bits, verb, prec) {
  const shortest = prec < 0;
  switch (verb) {
    case 'f':
      if (shortest) { const d = shortestDigits(x, bits); return placeDigits(d.digits, d.dp, Math.max(d.digits.length - d.dp, 0)); }
      return fixedDigits(x, prec);
    case 'e': case 'E': {
      let digits, exp;
      if (shortest) { const d = shortestDigits(x, bits); digits = d.digits.length > 1 ? `${d.digits[0]}.${d.digits.slice(1)}` : d.digits; exp = x === 0 ? 0 : d.dp - 1; }
      else ({ digits, exp } = expParts(x, prec));
      const s = digits + expText(exp);
      return verb === 'E' ? s.toUpperCase() : s;
    }
    case 'g': case 'G': {
      // strconv の %g：桁を決めてから、指数が -4 未満か eprec 以上なら指数の形
      let digits, dp;
      if (shortest) ({ digits, dp } = shortestDigits(x, bits));
      else {
        const p = prec === 0 ? 1 : prec;
        if (x === 0) { digits = '0'; dp = 1; }
        else {
          const e = expParts(x, p - 1);
          digits = e.digits.replace('.', '').replace(/0+$/, '') || '0';
          dp = e.exp + 1;
        }
      }
      let eprec = shortest ? 6 : (prec === 0 ? 1 : prec);
      if (!shortest && eprec > digits.length && digits.length >= dp) eprec = digits.length;
      if (shortest) eprec = 6;
      const exp = dp - 1;
      let s;
      if (x !== 0 && (exp < -4 || exp >= eprec)) {
        s = (digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits) + expText(exp);
      } else {
        s = placeDigits(digits, dp, Math.max(digits.length - dp, 0));
      }
      return verb === 'G' ? s.toUpperCase() : s;
    }
  }
  return String(x);
}

// ── 値の書き方 ─────────────────────────────────────────────────────────────────

/** 動的な型を取り出す（インターフェースの値は中身の型と値に） */
function unwrap(v, t) {
  if (isGoIface(v)) return [v.v, v.t];
  if (isIface(t)) return [v, null];   // nil のインターフェース
  return [v, t];
}

let fakeAddr = 0xc000010000;
let addrs = new WeakMap();
/** 実行ごとに、見かけのアドレスを最初から振り直す（同じプログラムは何度実行しても同じ出力） */
export function resetAddrs() { fakeAddr = 0xc000010000; addrs = new WeakMap(); }
function fakeAddress(v) {
  const key = v?.target ?? v?.scope ?? v;
  if (key && typeof key === 'object') {
    if (!addrs.has(key)) { addrs.set(key, fakeAddr); fakeAddr += 0x10; }
    return `0x${addrs.get(key).toString(16)}`;
  }
  return '0xc000010000';
}

/**
 * 1 つの値を書く
 * @param {*} v 値
 * @param {GoType|null} t 型（null は nil のインターフェース）
 * @param {string} verb 'v'・'d' など
 * @param {object} f 書式の指定 { plus, minus, sharp, space, zero, width, prec, plusV, sharpV }
 * @param {object} ctx { callMethod(v, t, name) → 文字列か undefined }
 * @param {number} depth 入れ子の深さ
 */
export function formatValue(v, t, verb, f, ctx, depth = 0) {
  const declared = t;
  [v, t] = unwrap(v, t);
  if (t === null) {
    // 入れ子の中の nil のインターフェース：%#v は型を付ける（[]error{error(nil)}。いちばん外は <nil>）
    if (f.sharpV && depth > 0 && declared) return ASCII(`${typeString(declared, true)}(nil)`);
    if (verb === 'T' || verb === 'v') return pad('<nil>', f);
    return pad(`%!${verb}(<nil>)`, f);
  }
  if (verb === 'T') return pad(ASCII(typeString(t, true)), f);
  if (verb === 'p') return pad(fakeAddress(v), f);
  // Error()・String()（%v・%s・%q・%x・%X。%#v は使わない）
  if (!f.sharpV && 'vsqxX'.includes(verb) && ctx?.callMethod) {
    const errMsg = errorText(v, t, ctx);
    if (errMsg !== undefined) return formatString(errMsg, verb, f);
    if (hasMethod(t, 'String')) {
      const s = ctx.callMethod(v, t, 'String');
      if (s !== undefined) return formatString(s, verb, f);
    }
  }
  const u = under(t);
  switch (u.kind) {
    case 'basic':
      if (u.cls === 'bool') return verb === 't' || verb === 'v' ? pad(String(v), f) : badVerb(verb, t, pad(String(v), f), f);
      if (u.cls === 'int') return formatInt(v, t, verb, f);
      if (u.cls === 'float') return formatFloat(v, u.bits, verb, f, t);
      if (u.cls === 'string') return formatString(v, verb, f, t);
      break;
    case 'pointer': {
      if (v === null) return verb === 'v' || verb === 's' ? pad('<nil>', f) : pad(`%!${verb}(<nil>)`, f);
      if (depth === 0) {
        const target = ptrLoad(v);
        const eu = under(u.elem);
        if (['struct', 'array', 'slice', 'map'].includes(eu.kind)) return ASCII('&') + formatValue(target, u.elem, verb, f, ctx, depth + 1);
      }
      return pad(fakeAddress(v), f);
    }
    case 'slice': case 'array': {
      const elems = u.kind === 'slice' ? sliceElems(v) : v;
      if (u.elem === T.uint8 && (verb === 's' || verb === 'q' || verb === 'x' || verb === 'X')) {
        return formatString(elems.map(b => String.fromCharCode(b)).join(''), verb, f);
      }
      if (f.sharpV) {
        if (u.kind === 'slice' && v === null) return ASCII(`${typeString(t, true)}(nil)`);
        return ASCII(`${typeString(t, true)}{`) + elems.map(e => formatValue(e, u.elem, verb, f, ctx, depth + 1)).join(ASCII(', ')) + ASCII('}');
      }
      return ASCII('[') + elems.map(e => formatValue(e, u.elem, verb, f, ctx, depth + 1)).join(ASCII(' ')) + ASCII(']');
    }
    case 'map': {
      const items = v ? sortedItems(v, u.key) : [];
      if (f.sharpV) {
        if (v === null) return ASCII(`${typeString(t, true)}(nil)`);
        return ASCII(`${typeString(t, true)}{`) + items.map(it => formatValue(it.k, u.key, verb, f, ctx, depth + 1) + ASCII(':') + formatValue(it.v, u.elem, verb, f, ctx, depth + 1)).join(ASCII(', ')) + ASCII('}');
      }
      return ASCII('map[') + items.map(it => formatValue(it.k, u.key, verb, f, ctx, depth + 1) + ASCII(':') + formatValue(it.v, u.elem, verb, f, ctx, depth + 1)).join(ASCII(' ')) + ASCII(']');
    }
    case 'struct': {
      const parts = u.fields.map(fd => {
        const val = formatValue(v.fields[fd.name], fd.type, verb, { ...f }, /^[A-Z]/.test(fd.name) ? ctx : null, depth + 1);
        if (f.sharpV) return ASCII(`${fd.name}:`) + val;
        return f.plusV ? ASCII(`${fd.name}:`) + val : val;
      });
      if (f.sharpV) return ASCII(`${typeString(t, true)}{`) + parts.join(ASCII(', ')) + ASCII('}');
      return ASCII('{') + parts.join(ASCII(' ')) + ASCII('}');
    }
    case 'iface': return pad('<nil>', f);
    case 'func': return v === null ? pad('<nil>', f) : pad(fakeAddress(v), f);
    case 'chan':
      // チャネルは、%v でアドレスを書く（nil は <nil>。%#v は (chan int)(nil)）
      if (f.sharpV) return ASCII(`(${typeString(t, true)})(${v === null ? 'nil' : fakeAddress(v)})`);
      return v === null ? pad('<nil>', f) : pad(fakeAddress(v), f);
  }
  return pad('?', f);
}

/** 動的な型 t の値 v が error を満たすか（%w に渡せるか。errors.Is などが Error() を持つかを調べる） */
export function implementsError(v, t) {
  return !!t && (v?.__type__ === 'GoError' || hasMethod(t, 'Error'));
}

/** %w の誤り（%!w(型=値)）の値の部分：本物はメソッドを使わずに %v で書く */
function plainText(v, t) {
  if (v?.__type__ === 'GoError') {
    // *errors.errorString は &{文}。*fmt.wrapError・*fmt.wrapErrors は包んだ error を指すアドレスも書く
    const addr = (e) => (e === null ? '<nil>' : fakeAddress(e.v));
    if ('wrapped' in v) return ASCII('&{') + v.msg + ASCII(` ${addr(v.wrapped)}}`);
    if ('wrappedList' in v) return ASCII('&{') + v.msg + ASCII(` [${v.wrappedList.map(addr).join(' ')}]}`);
    return ASCII('&{') + v.msg + ASCII('}');
  }
  return formatValue(v, t, 'v', {}, null);
}

/** error の値の文字列（errors.New の値・Error() を持つ値）。なければ undefined */
function errorText(v, t, ctx) {
  if (v?.__type__ === 'GoError') return v.msg;
  if (hasMethod(t, 'Error')) return ctx.callMethod(v, t, 'Error');
  return undefined;
}

/** 型（か、それを指すポインタの型）がメソッドを持つか（埋め込んだフィールドから上がってきたメソッドも） */
function hasMethod(t, name) {
  if (t.builtinError) return name === 'Error';
  if (t.kind === 'named' && t.methods.has(name)) return t.methods.get(name).ptrRecv === false;
  if (t.kind === 'pointer' && t.elem.kind === 'named' && t.elem.methods.has(name)) return true;
  return !!promotedMethod(t, name);
}

/** map の要素をキーの順に（本物の fmt はキーで並べて書く。internal/fmtsort） */
function sortedItems(m, keyType) {
  return [...m.items].sort((a, b) => compareKeys(a.k, b.k));
}

function compareKeys(a, b) {
  if (isGoIface(a) && isGoIface(b)) return compareKeys(a.v, b.v);
  if (typeof a === 'number' || typeof a === 'bigint') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'string') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'boolean') return a === b ? 0 : a ? 1 : -1;
  if (isGoStruct(a)) {
    for (const k of Object.keys(a.fields)) { const c = compareKeys(a.fields[k], b.fields[k]); if (c) return c; }
    return 0;
  }
  if (isGoArray(a)) {
    for (let i = 0; i < a.length; i++) { const c = compareKeys(a[i], b[i]); if (c) return c; }
    return 0;
  }
  return 0;
}

/** 幅・左寄せ（幅はルーンの数で数える） */
function pad(s, f, zeroOk = false) {
  if (!f.width) return s;
  const n = stringRunes(s).length;
  if (n >= f.width) return s;
  const fill = f.width - n;
  if (f.minus) return s + ' '.repeat(fill);
  if (f.zero && zeroOk) {
    const sign = /^[+\- ]/.test(s) ? s[0] : '';
    return sign + '0'.repeat(fill) + s.slice(sign.length);
  }
  return ' '.repeat(fill) + s;
}

/** 動詞が型に合わない：%!動詞(型=値)。値の部分 text は、本物と同じく書式の幅・精度のまま %v で書いたもの（%.5z の 4 は int=00004） */
function badVerb(verb, t, text, f) {
  return pad(ASCII(`%!${verb}(${typeString(t, true)}=`) + text + ASCII(')'), { ...f, width: 0 });
}

function formatInt(v, t, verb, f) {
  const b = BigInt(v);
  const neg = b < 0n;
  const abs = neg ? -b : b;
  let digits, prefix = '';
  switch (verb) {
    case 'v': case 'd': digits = abs.toString(10); break;
    case 'b': digits = abs.toString(2); break;
    case 'o': digits = abs.toString(8); if (f.sharp) prefix = '0'; break;
    case 'O': digits = abs.toString(8); prefix = '0o'; break;
    case 'x': digits = abs.toString(16); if (f.sharp) prefix = '0x'; break;
    case 'X': digits = abs.toString(16).toUpperCase(); if (f.sharp) prefix = '0X'; break;
    case 'c': return pad(runeToString(v), f);
    case 'q': return pad(quoteRune(Number(v)), f);
    case 'U': {
      const h = abs.toString(16).toUpperCase().padStart(4, '0');
      return pad(`U+${h}${f.sharp ? ` '${runeToString(v)}'` : ''}`, f);
    }
    default: return badVerb(verb, t, formatInt(v, t, 'v', f), f);
  }
  if (f.prec !== undefined && f.prec >= 0) digits = f.prec === 0 && abs === 0n ? '' : digits.padStart(f.prec, '0');
  const sign = neg ? '-' : f.plus ? '+' : f.space ? ' ' : '';
  if (f.width && f.zero && !f.minus && (f.prec === undefined || f.prec < 0)) {
    const len = sign.length + prefix.length + digits.length;
    if (len < f.width) digits = '0'.repeat(f.width - len) + digits;
  }
  return pad(sign + prefix + digits, f);
}

function formatFloat(x, bits, verb, f, t) {
  let body;
  const prec = f.prec ?? -1;
  switch (verb) {
    case 'v': body = formatFloatV(x, bits, 'g', prec); break;
    case 'g': case 'G': body = formatFloatV(x, bits, verb, prec); break;
    case 'e': case 'E': body = formatFloatV(x, bits, verb, prec < 0 ? 6 : prec); break;
    case 'f': case 'F': body = formatFloatV(x, bits, 'f', prec < 0 ? 6 : prec); break;
    default: return badVerb(verb, t, formatFloat(x, bits, 'v', f, t), f);
  }
  if (f.plus && !/^[-+]/.test(body)) body = `+${body}`;
  else if (f.space && !/^[-+]/.test(body)) body = ` ${body}`;
  if (body === '+Inf' && !f.plus) body = '+Inf';
  return pad(body, f, Number.isFinite(x));
}

/** 文字列の幅そろえ。本物（fmt の padString）と同じく、0 のフラグは文字列も 0 で埋める（%05s の a は 0000a。符号は見ない） */
function padString(s, f) {
  if (!f.zero || f.minus || !f.width) return pad(s, f);
  return '0'.repeat(Math.max(0, f.width - stringRunes(s).length)) + s;
}

function formatString(s, verb, f, t = T.string) {
  switch (verb) {
    case 'v': case 's': {
      if (f.sharpV) return padString(quoteString(s), f);
      const r = f.prec !== undefined && f.prec >= 0 ? truncRunes(s, f.prec) : s;
      return padString(r, f);
    }
    case 'q': return padString(quoteString(f.prec !== undefined && f.prec >= 0 ? truncRunes(s, f.prec) : s), f);
    case 'x': case 'X': {
      // 本物（fmt の fmtSbx）と同じ：精度はバイトの数の上限、空白のフラグはバイトの間を空白で区切る（% x → 61 62）、
      // # は 0x を付ける（空白と一緒なら、バイトごとに付ける）
      const n = f.prec !== undefined && f.prec >= 0 ? Math.min(f.prec, s.length) : s.length;
      const pre = f.sharp ? `0${verb}` : '';
      const hex = [];
      for (let i = 0; i < n; i++) hex.push(s.charCodeAt(i).toString(16).padStart(2, '0'));
      let h = f.space ? hex.map(b => pre + b).join(' ') : (n > 0 ? pre : '') + hex.join('');
      if (verb === 'X') h = h.toUpperCase();
      return padString(h, f);
    }
  }
  return badVerb(verb, t, formatString(s, 'v', f, t), f);
}

function truncRunes(s, n) {
  let i = 0, k = 0;
  while (i < s.length && k < n) { i += decodeRune(s, i)[1]; k++; }
  return s.slice(0, i);
}

/** strconv.Quote（表示できる文字はそのまま。制御文字・不正なバイトはエスケープ） */
export function quoteString(s) {
  let out = '"';
  for (let i = 0; i < s.length;) {
    const [r, n] = decodeRune(s, i);
    if (r === 0xfffd && n === 1 && s.charCodeAt(i) >= 0x80) { out += `\\x${s.charCodeAt(i).toString(16).padStart(2, '0')}`; i += 1; continue; }
    out += quoteChar(r, '"');
    i += n;
  }
  return `${out}"`;
}

function quoteRune(r) {
  return `'${quoteChar(r, "'")}'`;
}

function quoteChar(r, q) {
  const esc = { 7: '\\a', 8: '\\b', 12: '\\f', 10: '\\n', 13: '\\r', 9: '\\t', 11: '\\v', 92: '\\\\' };
  if (esc[r]) return esc[r];
  if (r === q.charCodeAt(0)) return `\\${q}`;
  if (r < 0x20 || r === 0x7f) return `\\x${r.toString(16).padStart(2, '0')}`;
  // 表示できない文字（本物の unicode.IsPrint：文字・記号・数字・句読点と ASCII の空白のほか）は \u・\U で
  if (r >= 0x80 && !/[\p{L}\p{M}\p{N}\p{P}\p{S}]/u.test(String.fromCodePoint(r))) {
    return r < 0x10000 ? `\\u${r.toString(16).padStart(4, '0')}` : `\\U${r.toString(16).padStart(8, '0')}`;
  }
  return runeToString(r);
}

// ── Print・Println・Printf ─────────────────────────────────────────────────────

/** fmt.Sprint：どちらも文字列でない値の間に空白を入れる */
export function sprint(args, ctx) {
  let out = '';
  args.forEach(([v, t], i) => {
    const isStr = (x) => { const [, dt] = unwrap(x[0], x[1]); return dt && under(dt).kind === 'basic' && under(dt).cls === 'string'; };
    if (i > 0 && !isStr(args[i - 1]) && !isStr(args[i])) out += ' ';
    out += formatValue(v, t, 'v', {}, ctx);
  });
  return out;
}

/** fmt.Sprintln：いつも空白で区切り、最後に改行 */
export function sprintln(args, ctx) {
  return `${args.map(([v, t]) => formatValue(v, t, 'v', {}, ctx)).join(' ')}\n`;
}

/** 書式の中の数（本物の parsenum。100 万を超える数は「数がない」とし、書式の終わりまで読んだことにする） */
function parseNum(format, i, end) {
  let num = 0, isNum = false;
  for (; i < end && format[i] >= '0' && format[i] <= '9'; i++) {
    if (num > 1e6 || num < -1e6) return [0, false, end];
    num = num * 10 + (format.charCodeAt(i) - 48);
    isNum = true;
  }
  return [num, isNum, i];
}

/** 引数番号 [n]（本物の parseArgNumber）。返すのは [0 から数えた番号, 読んだ長さ, 正しい形か] */
function parseArgNumber(format, i) {
  if (format.length - i < 3) return [0, 1, false];
  for (let j = i + 1; j < format.length; j++) {
    if (format[j] === ']') {
      const [n, ok, newi] = parseNum(format, i + 1, j);
      if (!ok || newi !== j) return [0, j - i + 1, false];
      return [n - 1, j - i + 1, true];
    }
  }
  return [0, 1, false];
}

/** 幅・精度の * に渡した引数を int として読む（本物の intFromArg）。整数でない・大きすぎるは「数がない」 */
function intFromArg(args, argNum) {
  if (argNum >= args.length) return [0, false, argNum];
  const [v, t] = unwrap(args[argNum][0], args[argNum][1]);
  let num = 0, isInt = false;
  if (t && isInteger(t)) { num = Number(v); isInt = true; }
  if (num > 1e6 || num < -1e6) { num = 0; isInt = false; }
  return [num, isInt, argNum + 1];
}

/**
 * fmt.Sprintf（書式はバイトの列）。本物の doPrintf と同じ順に読む：フラグ → 引数番号 → 幅 → 精度 → 引数番号 → 動詞。
 * 引数番号 %[n]d は n 番目の引数（1 から数える）を使い、その後の動詞は n+1 番目から続ける。番号が範囲の外・形が正しくないときは
 * %!d(BADINDEX)。番号を 1 回でも使ったら、余った引数（%!(EXTRA …)）は調べない
 * @param {number[]} [wrapped] fmt.Errorf のときだけ渡す。%w の引数の番号を書き足す（本物の p.wrappedErrs）
 */
export function sprintf(format, args, ctx, wrapped) {
  let out = '';
  let argNum = 0;
  let reordered = false;
  const end = format.length;
  for (let i = 0; i < end;) {
    const c = format[i];
    if (c !== '%') { out += c; i++; continue; }
    i++;
    let goodArgNum = true;
    let afterIndex = false;
    /** 引数番号があれば読む（本物の argNumber） */
    const argNumber = () => {
      if (i >= end || format[i] !== '[') { afterIndex = false; return; }
      reordered = true;
      const [index, wid, ok] = parseArgNumber(format, i);
      i += wid;
      afterIndex = ok;
      if (ok && index >= 0 && index < args.length) argNum = index;
      else goodArgNum = false;
    };
    const f = {};
    // フラグ
    for (; i < end; i++) {
      const ch = format[i];
      if (ch === '+') f.plus = true;
      else if (ch === '-') f.minus = true;
      else if (ch === '#') f.sharp = true;
      else if (ch === ' ') f.space = true;
      else if (ch === '0') f.zero = !f.minus;
      else break;
    }
    argNumber();
    // 幅
    if (i < end && format[i] === '*') {
      i++;
      let present;
      [f.width, present, argNum] = intFromArg(args, argNum);
      if (!present) out += '%!(BADWIDTH)';
      if (f.width < 0) { f.minus = true; f.zero = false; f.width = -f.width; }
      afterIndex = false;
    } else {
      let present;
      [f.width, present, i] = parseNum(format, i, end);
      if (afterIndex && present) goodArgNum = false;   // %[3]2d
    }
    // 精度
    if (i < end && format[i] === '.') {
      i++;
      if (afterIndex) goodArgNum = false;   // %[3].2d
      argNumber();
      if (i < end && format[i] === '*') {
        i++;
        let present;
        [f.prec, present, argNum] = intFromArg(args, argNum);
        if (f.prec < 0) present = false;   // 負の精度は「精度なし」で、本物は %!(BADPREC) も書く
        if (!present) { f.prec = undefined; out += '%!(BADPREC)'; }
        afterIndex = false;
      } else {
        [f.prec, , i] = parseNum(format, i, end);
      }
    }
    if (!afterIndex) argNumber();
    if (i >= end) { out += '%!(NOVERB)'; break; }
    // 動詞（UTF-8 の 1 文字）
    const [vr, vn] = decodeRune(format, i);
    const verb = String.fromCodePoint(vr);
    i += vn;
    if (verb === '%') { out += '%'; continue; }
    if (!goodArgNum) { out += ASCII(`%!${verb}(BADINDEX)`); continue; }
    if (argNum >= args.length) { out += ASCII(`%!${verb}(MISSING)`); continue; }
    const [v, t] = args[argNum++];
    if (verb === 'w') {
      // %w：fmt.Errorf の error の引数だけ %v として書く。ほかは %!w(型=値)
      if (wrapped) wrapped.push(argNum - 1);
      const [dv, dt] = unwrap(v, t);
      if (wrapped && implementsError(dv, dt)) { out += formatValue(v, t, 'v', f, ctx); continue; }
      out += dt ? badVerb(verb, dt, plainText(dv, dt), f) : formatValue(v, t, verb, f, ctx);
      continue;
    }
    if (verb === 'v') { if (f.plus) { f.plusV = true; f.plus = false; } if (f.sharp) { f.sharpV = true; f.sharp = false; } }
    out += formatValue(v, t, verb, f, ctx);
  }
  if (!reordered && argNum < args.length) {
    out += ASCII('%!(EXTRA ') + args.slice(argNum).map(([v, t]) => {
      const [, dt] = unwrap(v, t);
      return ASCII(`${dt ? typeString(dt, true) : '<nil>'}=`) + formatValue(v, t, 'v', {}, ctx);
    }).join(ASCII(', ')) + ASCII(')');
  }
  return out;
}

export { isInteger, ERROR_STRING, ptrIdentity };
