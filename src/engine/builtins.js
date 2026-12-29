/**
 * builtins.js — 標準パッケージの関数の動き（型は packages.js）
 *
 * 引数は評価器の値（values.js）。...any の引数はインターフェースの値（{ t, v }）のスライス。
 * ctx：{ write(s)・callMethod(v, t, name)・callFunc(f, args)・callIfaceMethod(iv, name, args)・panic(kind, ja, en)・errorPanic(ja, en)・rt・loc }
 */
import { ExitSignal, unsupportedSplit, unsupportedReader, unsupportedRandSource, unsupportedWriter } from './errors.js';
import {
  T, ANY, ERROR, ERROR_STRING, WRAP_ERROR, WRAP_ERRORS, JOIN_ERROR, sliceOf, under, identical, comparable, pointerTo, isIface, isPointer, missingMethod,
} from './types.js';
import {
  sliceElems, makeSlice, makeArray, box, decodeRune, runeToString, encodeString, decodeString, ptrStore, isGoIface, norm,
  isGoArray, isGoStruct, isGoPtr, copyValue, assignInPlace, makeStruct, ptrTo, ptrLoad, valuesEqual, makeMap, mapGet, mapSet, mapDelete,
} from './values.js';
import {
  BUFIO_SCANNER, BUFIO_READER, SORT_REVERSE, STRCONV_NUMERROR, OS_FILE, STRINGS_READER, RAND_RNGSOURCE, RAND_RAND, RAND_SOURCE, RAND_V2_PCG, RAND_V2_RAND,
  LIST_ELEMENT, LIST_LIST, STRINGS_BUILDER, LOG_LOGGER,
} from './packages.js';
import { growCap, roundupsize } from './sizes.js';
import { pdqsort, stable, bitsLen } from './gosort.js';
import * as heap from './goheap.js';
import { listOps } from './golist.js';
import { RngSource, RandV1, PCG, RandV2, globalRands } from './gorand.js';
import { sprint, sprintln, sprintf, quoteString, implementsError } from './fmt.js';
import { parseInt, parseUint, parseFloat, parseBool, formatFloat } from './strconv.js';
import { GoPanic } from './errors.js';
import { arrayOf } from './types.js';
import { noteHeapWrite } from 'js-interpreter/core';

const tuple = (values) => ({ __type__: 'GoTuple', values });

/** ...any のスライス → [[値, 型], …]（fmt に渡す形） */
const anyArgs = (s) => sliceElems(s).map(x => (isGoIface(x) ? [x.v, x.t] : [null, null]));

/** errors.New・fmt.Errorf の値（本物は *errors.errorString） */
const newError = (msg) => box({ __type__: 'GoError', msg }, ERROR_STRING);

/** 文字列を値にするパニック（本物の panic("…")。runtime error: は付かず、recover の値は string） */
function stringPanic(ja, en, ctx) {
  const p = new GoPanic('custom', ja, ctx.loc, `panic: ${en}`);
  p.value = box(encodeString(en), T.string);
  return p;
}

/** fmt.Errorf（本物と同じ：%w がなければ *errors.errorString・1 つなら *fmt.wrapError・2 つ以上なら *fmt.wrapErrors） */
function errorf(args, ctx) {
  const raw = sliceElems(args[1]);
  const wrapped = [];
  const msg = sprintf(args[0], anyArgs(args[1]), ctx, wrapped);
  const asError = (x) => (isGoIface(x) && implementsError(x.v, x.t) ? x : null);
  if (wrapped.length === 0) return newError(msg);
  if (wrapped.length === 1) return box({ __type__: 'GoError', msg, wrapped: asError(raw[wrapped[0]]) }, WRAP_ERROR);
  const nums = [...wrapped].sort((a, b) => a - b);
  const list = [];
  nums.forEach((n, i) => { if (i > 0 && nums[i - 1] === n) return; const e = asError(raw[n]); if (e) list.push(e); });
  return box({ __type__: 'GoError', msg, wrappedList: list }, WRAP_ERRORS);
}

/** メソッド name が、引数 params・戻り値 results の形をしているか */
function methodShape(ctx, t, name, params, results) {
  const m = ctx.findMethod(t, name);
  if (!m?.type) return false;
  const ft = m.type;
  return ft.params.length === params.length && ft.results.length === results.length && !ft.variadic
    && ft.params.every((p, i) => identical(p, params[i])) && ft.results.every((r, i) => identical(r, results[i]));
}

/**
 * err の Unwrap（本物の errors.Unwrap・errors.Is と同じ型の調べ方）。errors.Unwrap は Unwrap() error だけを見る（onlyOne）
 * @returns {{ one: object|null }|{ many: object[] }|null} Unwrap() error・Unwrap() []error・どちらもない
 */
function unwrapError(err, ctx, onlyOne = false) {
  if (err.v?.__type__ === 'GoError') {
    if ('wrapped' in err.v) return { one: err.v.wrapped };
    if ('wrappedList' in err.v) return onlyOne ? null : { many: err.v.wrappedList };
    return null;
  }
  if (methodShape(ctx, err.t, 'Unwrap', [], [ERROR])) return { one: ctx.callIfaceMethod(err, 'Unwrap', []) ?? null };
  if (!onlyOne && methodShape(ctx, err.t, 'Unwrap', [], [sliceOf(ERROR)])) return { many: sliceElems(ctx.callIfaceMethod(err, 'Unwrap', [])) };
  return null;
}

/** errors.Is の繰り返し（本物の errors.is） */
function errorIs(err, target, targetComparable, ctx) {
  for (;;) {
    if (targetComparable && valuesEqual(err, target)) return true;
    if (methodShape(ctx, err.t, 'Is', [ERROR], [T.bool]) && ctx.callIfaceMethod(err, 'Is', [target])) return true;
    const u = unwrapError(err, ctx);
    if (!u) return false;
    if (u.many) return u.many.some(e => e !== null && errorIs(e, target, targetComparable, ctx));
    if (u.one === null) return false;
    err = u.one;
  }
}

/** err の Error() の文面 */
const errorMessage = (err, ctx) => (err.v?.__type__ === 'GoError' ? err.v.msg : ctx.callMethod(err.v, err.t, 'Error'));

/** errors.As の繰り返し（本物の errors.as）：鎖をたどり、*target の型に代入できる最初の error を *target に入れる */
function errorAs(err, target, et, ctx) {
  const ptr = target.v;
  for (;;) {
    // *target が error なら、どの error も入る（*errors.errorString などはメソッドの表を持たないので、先に調べる）
    if (isIface(et) ? identical(et, ERROR) || missingMethod(err.t, et) === null : identical(err.t, et)) {
      ptrStore(ptr, isIface(et) ? err : err.v);
      return true;
    }
    // As(any) bool のメソッドを持つなら、target（any にした *T）を渡して聞く
    if (methodShape(ctx, err.t, 'As', [ANY], [T.bool]) && ctx.callIfaceMethod(err, 'As', [target])) return true;
    const u = unwrapError(err, ctx);
    if (!u) return false;
    if (u.many) return u.many.some(e => e !== null && errorAs(e, target, et, ctx));
    if (u.one === null) return false;
    err = u.one;
  }
}

/** strconv.ErrSyntax・strconv.ErrRange（実行ごとに 1 つ。errors.Is で比べられるように、NumError の Err と同じ値） */
export function strconvSentinel(rt, name) {
  rt.strconvErrors ??= {
    'strconv.ErrSyntax': newError('invalid syntax'), 'strconv.ErrRange': newError('value out of range'), 'io.EOF': newError('EOF'),
    'bufio.ErrInvalidUnreadByte': newError('bufio: invalid use of UnreadByte'), 'bufio.ErrInvalidUnreadRune': newError('bufio: invalid use of UnreadRune'),
  };
  return rt.strconvErrors[name];
}

/** []string のスライスを作る */
function stringSlice(items) {
  const arr = makeArray(arrayOf(T.string, items.length), items);
  arr.__g.backing = true;
  return makeSlice(sliceOf(T.string), arr, 0, items.length, items.length);
}

const isSpace = (c) => c === 32 || (c >= 9 && c <= 13) || c === 0x85 || c === 0xa0;

/** 文字列を Unicode の大文字・小文字に（UTF-8 のまま） */
const mapCase = (s, upper) => encodeString(upper ? decodeString(s).toUpperCase() : decodeString(s).toLowerCase());

/** 文字列を rune ごとに分ける → [[rune, 始まり, 終わり], …]（バイトの位置） */
function runesOf(s) {
  const out = [];
  for (let i = 0; i < s.length;) { const [r, n] = decodeRune(s, i); out.push([r, i, i + n]); i += n; }
  return out;
}

/** strings.Trim・TrimLeft・TrimRight：cutset に含まれる rune を端から取り除く */
function trimCutset(s, cutset, left, right) {
  if (s === '' || cutset === '') return s;
  const set = new Set(runesOf(cutset).map(([r]) => r));
  const rs = runesOf(s);
  let a = 0, b = rs.length;
  if (left) while (a < b && set.has(rs[a][0])) a++;
  if (right) while (b > a && set.has(rs[b - 1][0])) b--;
  return a === b ? '' : s.slice(rs[a][1], rs[b - 1][2]);
}

/**
 * strings.EqualFold の 1 文字：本物の unicode.SimpleFold の輪（k・K・K（ケルビン）など）が同じか。
 * 正規表現の i・u は Unicode の単純な畳み込み（CaseFolding.txt の C と S）で比べ、本物の輪と同じ組に分かれる
 * （ı と I・İ と i は別の組。大文字・小文字に変えて比べると ı と I が同じになってしまう）
 */
const foldEq = (x, y) => x === y || new RegExp(`^\\u{${x.toString(16)}}$`, 'iu').test(String.fromCodePoint(y));

/** strings.Title の区切り（本物の isSeparator と同じ） */
function isTitleSep(r) {
  if (r <= 0x7f) {
    if ((r >= 48 && r <= 57) || (r >= 97 && r <= 122) || (r >= 65 && r <= 90) || r === 95) return false;
    return true;
  }
  const c = String.fromCodePoint(r);
  if (/[\p{L}\p{Nd}]/u.test(c)) return false;
  return /\p{White_Space}/u.test(c);   // 本物の unicode.IsSpace（U+0085 は空白、U+FEFF は空白でない）
}

/**
 * 1 文字をタイトル文字に（本物の unicode.ToTitle。UnicodeData の単純なタイトル文字の対応）。
 * ほとんどは大文字と同じで、違うのは：2 文字を合わせた文字（ǆ → ǅ）・ジョージア文字（そのまま）・
 * イオタの下書きのあるギリシャ文字（ᾳ → ᾼ。JS の toUpperCase は 2 文字の ΑΙ にする）。
 * 1 文字に収まらない変換（ß → SS）はしない
 */
function titleRune(r, bytes) {
  let t = null;
  if (r >= 0x1c4 && r <= 0x1cc) t = 0x1c5 + 3 * Math.floor((r - 0x1c4) / 3);
  else if (r >= 0x1f1 && r <= 0x1f3) t = 0x1f2;
  else if ((r >= 0x10d0 && r <= 0x10fa) || (r >= 0x10fd && r <= 0x10ff)) t = r;
  else if (r >= 0x1f80 && r <= 0x1fa7 && (r & 8) === 0) t = r + 8;
  else if (r === 0x1fb3 || r === 0x1fc3 || r === 0x1ff3) t = r + 9;
  if (t !== null) return t === r ? bytes : encodeString(String.fromCodePoint(t));
  const u = String.fromCodePoint(r).toUpperCase();
  return [...u].length === 1 ? encodeString(u) : bytes;
}

/**
 * fmt.Scan・Scanln が os.Stdin を読む状態（本物の fmt の ss と readRune と同じ）。
 * 本物は os.Stdin を 1 文字ずつ読み、語の終わりを確かめるために読んだ次の 1 文字（先読み）を UnreadRune で持つ。
 * 先読みは呼び出しの間だけ持ち、呼び出しが終わると捨てる（その 1 文字は読んだことになる。語のあとの改行・空白が消えるのはこのため）
 */
function scanState(stdin) {
  let peek = null;
  return {
    get() {
      if (peek !== null) { const r = peek; peek = null; return r; }
      if (stdin.pos >= stdin.text.length) return null;
      const c = String.fromCodePoint(stdin.text.codePointAt(stdin.pos));
      stdin.pos += c.length;
      return c;
    },
    unread(c) { if (c !== null) peek = c; },
  };
}

const ScanEOF = Symbol('io.EOF');
/** Scan の誤り（文面か、strconv の *NumError の値） */
class ScanError { constructor(msg, err = null) { this.msg = msg; this.err = err; } }
const isScanSpace = (c) => isWordSpace(c.codePointAt(0));

/** 本物の ss.SkipSpace：空白を読み飛ばす。Scanln は改行で "unexpected newline"（その改行は読んだことになる） */
function skipSpace(ss, nlIsSpace) {
  for (;;) {
    const r = ss.get();
    if (r === null) return;
    if (r === '\r') { const n = ss.get(); ss.unread(n); if (n === '\n') continue; }
    if (r === '\n') { if (nlIsSpace) continue; throw new ScanError('unexpected newline'); }
    if (!isScanSpace(r)) { ss.unread(r); return; }
  }
}

/** 本物の ss.notEOF：読むものがなければ io.EOF */
function notEOF(ss) {
  const r = ss.get();
  if (r === null) throw ScanEOF;
  ss.unread(r);
}

/** 本物の ss.accept：次の 1 文字が chars のどれかなら読む（違えば先読みに戻す） */
function accept(ss, chars) {
  const r = ss.get();
  if (r !== null && chars.includes(r)) return r;
  ss.unread(r);
  return null;
}

/** 1 つの値を読む（本物の ss.scanOne の int・float・string・bool） */
function scanOne(ss, t, nlIsSpace, ctx) {
  const u = under(t);
  skipSpace(ss, nlIsSpace);
  notEOF(ss);
  if (u.cls === 'bool') {
    // 本物の scanBool：1 文字目で決め、true・false の残りの文字だけを読む（"4" は false で、1 文字だけ読む）
    const r = ss.get();
    const rest = (s) => { for (const c of s) if (!accept(ss, c + c.toUpperCase())) throw new ScanError('syntax error scanning boolean'); };
    if (r === '1') return true;
    if (r === 't' || r === 'T') { if (accept(ss, 'rR')) rest('ue'); return true; }
    if (r === 'f' || r === 'F') { if (accept(ss, 'aA')) rest('lse'); return false; }
    return false;
  }
  if (u.cls === 'int') return scanInt(ss, u, ctx);
  if (u.cls === 'float') return scanFloat(ss, u, ctx);
  // string：空白までを 1 語として読む
  let word = '';
  for (let r = ss.get(); ; r = ss.get()) {
    if (r === null) break;
    if (isScanSpace(r)) { ss.unread(r); break; }
    word += r;
  }
  return encodeString(word);
}

/** 本物の ss.peek：次の 1 文字が chars のどれかか（読まない） */
function peek(ss, chars) {
  const r = ss.get();
  ss.unread(r);
  return r !== null && chars.includes(r);
}

/** 本物の ss.accept の続け読み：chars の文字を読めるだけ読んで tok に足す */
function acceptAll(ss, chars) {
  let tok = '';
  for (let r = accept(ss, chars); r !== null; r = accept(ss, chars)) tok += r;
  return tok;
}

const DEC = '0123456789_';

/**
 * 本物の scanInt・scanUint（%v）：int は符号、続いて基数の前置き（0b・0o・0x・先頭の 0 は 8 進）と、その基数の数字と _ を読み、
 * strconv.ParseInt・ParseUint（基数 0）で数にする。型の幅を超えたら "integer overflow on token …"
 */
function scanInt(ss, u, ctx) {
  let tok = u.signed ? (accept(ss, '+-') ?? '') : '';
  let digits = DEC, haveDigits = false;
  if (peek(ss, '0')) {
    tok += accept(ss, '0');
    haveDigits = true;
    const p = accept(ss, 'bBoOxX');
    if (p !== null) tok += p;
    digits = p === null || 'oO'.includes(p) ? '01234567_' : 'bB'.includes(p) ? '01_' : '0123456789aAbBcCdDeEfF_';
  }
  if (!haveDigits) {
    notEOF(ss);
    const d = accept(ss, digits);
    if (d === null) throw new ScanError('expected integer');
    tok += d;
  }
  tok += acceptAll(ss, digits);
  const name = u.signed ? 'strconv.ParseInt' : 'strconv.ParseUint';
  const r = u.signed ? parseInt(tok, 0, 64) : parseUint(tok, 0, 64);
  if (r.why) throw new ScanError(null, numError(name, tok, r, ctx));
  if (u.bits < 64) {
    const lim = 1n << BigInt(u.bits - (u.signed ? 1 : 0));
    if (r.n >= lim || r.n < (u.signed ? -lim : 0n)) throw new ScanError(`${u.signed ? '' : 'unsigned '}integer overflow on token ${tok}`);
  }
  return norm(r.n);
}

/** 本物の floatToken：NaN・符号・Inf・（0x）数字・小数点・指数だけを読む（"1.5abc" は 1.5 まで） */
function floatToken(ss) {
  let tok = '';
  const acc = (chars) => { const r = accept(ss, chars); if (r !== null) tok += r; return r !== null; };
  if (acc('nN') && acc('aA') && acc('nN')) return tok;
  acc('+-');
  if (acc('iI') && acc('nN') && acc('fF')) return tok;
  let digits = DEC, exp = 'eEpP';
  if (acc('0') && acc('xX')) { digits = '0123456789aAbBcCdDeEfF_'; exp = 'pP'; }
  tok += acceptAll(ss, digits);
  if (acc('.')) tok += acceptAll(ss, digits);
  if (acc(exp)) { acc('+-'); tok += acceptAll(ss, DEC); }
  return tok;
}

/** 本物の convertFloat：10 進の数に p の指数（2 の累乗。1.5p2 は 6）が付いたら自分で計算し、ほかは strconv.ParseFloat */
function scanFloat(ss, u, ctx) {
  const str = floatToken(ss);
  const fail = (r, name = 'strconv.ParseFloat') => { throw new ScanError(null, numError(name, str, r, ctx)); };
  const p = str.indexOf('p');
  if (p >= 0 && !/[xX]/.test(str)) {
    const r = parseFloat(str.slice(0, p), u.bits);
    if (r.why) fail(r);
    const m = parseInt(str.slice(p + 1), 10, 0);
    if (m.why) fail(m, 'strconv.Atoi');
    return r.f * 2 ** Number(m.n);
  }
  const r = parseFloat(str, u.bits);
  if (r.why) fail(r);
  return r.f;
}

/** fmt.Scan・fmt.Scanln（line）。読めた数と error を返す */
function scan(args, ctx, line) {
  const ptrs = sliceElems(args[0]);
  const ss = scanState(ctx.rt.stdin);
  let n = 0;
  try {
    for (const p of ptrs) {
      ptrStore(p.v, scanOne(ss, under(p.t).elem, !line, ctx));
      n++;
    }
    if (line) {
      // 本物の Scanln：最後の値のあとは、空白だけを読み飛ばして改行か入力の終わりが来るはず
      for (;;) {
        const r = ss.get();
        if (r === null || r === '\n') break;
        if (!isScanSpace(r)) throw new ScanError('expected newline');
      }
    }
  } catch (e) {
    if (e === ScanEOF) return tuple([n, strconvSentinel(ctx.rt, 'io.EOF')]);
    if (e instanceof ScanError) return tuple([n, e.err ?? newError(e.msg)]);
    throw e;
  }
  return tuple([n, null]);
}

/** bufio.Scanner・bufio.Reader の中の状態（画面には見せない）。NewScanner・NewReader で作る。ない（ゼロ値）ときは、使うときに作る */
const scannerState = new WeakMap();
/**
 * Scanner の状態。buf・start・cap は本物の Scanner の中のバッファ（os.Stdin から読んでまだ渡していない文字。
 * buf は文字列、start は buf の中の読み終わった位置（文字）、cap はバッファの大きさ（バイト。最初の読み込みで 4096）、eof は入力の終わりを読んだか）
 */
const newScannerState = (zero, src = null) => ({ zero, src, token: null, done: false, err: null, split: 'bufio.ScanLines', called: false, pending: '', buf: '', start: 0, cap: 0, eof: false });

/** 1 文字（コードポイント）の UTF-8 のバイト数 */
const utf8Width = (cp) => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);
const utf8Len = (s) => { let n = 0; for (const c of s) n += utf8Width(c.codePointAt(0)); return n; };

/**
 * os.Stdin の Read：入力から最大 n バイトを読む（本物のパイプ・ファイルと同じく、あるだけ読む）。
 * 文字の途中では切らない（1 文字も入らなければ 1 文字だけ読む）。入力の終わりなら ''
 */
function readStdin(stdin, n) {
  const s = stdin.text;
  const start = stdin.pos;
  let bytes = 0;
  while (stdin.pos < s.length) {
    const cp = s.codePointAt(stdin.pos);
    const w = utf8Width(cp);
    if (bytes + w > n && stdin.pos > start) break;
    bytes += w;
    stdin.pos += cp > 0xffff ? 2 : 1;
    if (bytes >= n) break;
  }
  return s.slice(start, stdin.pos);
}

/**
 * strings.Reader から最大 n バイトを読む（Read と同じく i を進め、prevRune を -1 にする。readStdin と同じく、文字の途中では切らない。
 * 1 文字も入らなければ 1 文字だけ読む）。終わりなら ''
 */
function readStringsReader(p, n) {
  const f = ptrLoad(p).fields;
  const len = f.s.length;
  if (f.i >= len) return '';
  let j = Math.min(f.i + n, len);
  while (j > f.i && j < len && (f.s.charCodeAt(j) & 0xc0) === 0x80) j--;
  if (j === f.i) { j++; while (j < len && (f.s.charCodeAt(j) & 0xc0) === 0x80) j++; }
  const got = f.s.slice(f.i, j);
  noteHeapWrite();
  f.prevRune = -1;
  f.i = j;
  return decodeString(got);
}

/**
 * bufio.NewScanner・NewReader に渡した io.Reader から、読む関数（n バイトまで読んで JS の文字列を返す。終わりなら ''）を作る。
 * 読めるのは os.Stdin（*os.File）と *strings.Reader。nil は読むときにパニック（本物と同じ）。ほかの io.Reader はまだ対応していない
 */
function readerSource(iv, ctx) {
  if (iv === null) return null;
  const t = isPointer(iv.t) ? under(iv.t).elem : null;
  if (t !== OS_FILE && t !== STRINGS_READER) throw unsupportedReader(ctx.loc);
  if (iv.v === null) return null;
  if (t === OS_FILE) return (n) => readStdin(ctx.rt.stdin, n);
  return (n) => readStringsReader(iv.v, n);
}

/** 読む先から読む（読む先が nil なら、本物と同じく nil のポインタの参照でパニック） */
function readSource(st, n, ctx) {
  if (!st.src) throw ctx.panic('nil', '読む先（io.Reader）が nil です', 'invalid memory address or nil pointer dereference');
  return st.src(n);
}

/** []byte の b に、Go の文字列 bytes を先頭から書く */
function writeBytes(b, bytes) {
  if (bytes.length) noteHeapWrite();
  for (let k = 0; k < bytes.length; k++) b.array[b.offset + k] = bytes.charCodeAt(k);
}

/** strings.Reader のメソッド（本物の strings/reader.go と同じ動き） */
function stringsReaderMethod(name, args, ctx) {
  const f = ptrLoad(args[0]).fields;
  const eof = () => strconvSentinel(ctx.rt, 'io.EOF');
  const rest = f.s.length - f.i;
  switch (name) {
    case 'Len': return rest > 0 ? rest : 0;
    case 'Size': return f.s.length;
    case 'ReadByte':
      noteHeapWrite();
      f.prevRune = -1;
      if (rest <= 0) return tuple([0, eof()]);
      return tuple([f.s.charCodeAt(f.i++), null]);
    case 'ReadRune': {
      noteHeapWrite();
      if (rest <= 0) { f.prevRune = -1; return tuple([0, 0, eof()]); }
      f.prevRune = f.i;
      const [r, w] = decodeRune(f.s, f.i);
      f.i += w;
      return tuple([r, w, null]);
    }
    default: {   // Read
      const b = args[1];
      if (rest <= 0) return tuple([0, eof()]);
      const n = Math.min(b?.len ?? 0, rest);
      writeBytes(b, f.s.slice(f.i, f.i + n));
      noteHeapWrite();
      f.prevRune = -1;
      f.i += n;
      return tuple([n, null]);
    }
  }
}

/** os.File.Read（os.Stdin から len(b) バイトまで読む。入力の終わりなら 0 と io.EOF） */
function fileRead(b, ctx) {
  const n = b?.len ?? 0;
  if (n === 0) return tuple([0, null]);
  const got = encodeString(readStdin(ctx.rt.stdin, n)).slice(0, n);
  if (got === '') return tuple([0, strconvSentinel(ctx.rt, 'io.EOF')]);
  writeBytes(b, got);
  return tuple([got.length, null]);
}

const scannerOf = (p) => {
  const sc = ptrLoad(p);
  if (!scannerState.has(sc)) scannerState.set(sc, newScannerState(true));
  return scannerState.get(sc);
};

/** bufio.ScanWords の区切り（本物の bufio の isSpace と同じ文字） */
const isWordSpace = (c) => c === 32 || (c >= 9 && c <= 13) || c === 0x85 || c === 0xa0 || c === 0x1680 ||
  (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;

/**
 * バッファ s の pos から、区切り方 split で次の語を切り出す（[語, 次の pos]）。
 * 語の終わりがまだ見えない（atEOF でなく、もっと読まないと決まらない）ときは [null, 読み飛ばした pos]、
 * atEOF で語がなければ null
 */
function nextToken(split, s, pos, st, atEOF) {
  const cp = (i) => s.codePointAt(i);
  const width = (i) => (cp(i) > 0xffff ? 2 : 1);
  switch (split) {
    case 'bufio.ScanWords': {
      while (pos < s.length && isWordSpace(cp(pos))) pos += width(pos);
      if (pos >= s.length) return atEOF ? null : [null, pos];
      const start = pos;
      while (pos < s.length && !isWordSpace(cp(pos))) pos += width(pos);
      if (pos >= s.length && !atEOF) return [null, start];
      return [s.slice(start, pos), pos < s.length ? pos + width(pos) : pos];
    }
    case 'bufio.ScanRunes': return pos < s.length ? [s.slice(pos, pos + width(pos)), pos + width(pos)] : atEOF ? null : [null, pos];
    case 'bufio.ScanBytes': {
      // 1 文字の UTF-8 のバイトを 1 つずつ渡す（残りは st.pending に置く）
      if (pos >= s.length) return atEOF ? null : [null, pos];
      const b = encodeString(s.slice(pos, pos + width(pos)));
      st.pending = b.slice(1);
      return [null, pos + width(pos), b[0]];
    }
    default: {
      // ScanLines：改行を除き、行末の \r も除く。最後の改行のない行も 1 行
      const nl = s.indexOf('\n', pos);
      if (nl < 0 && !atEOF) return [null, pos];
      if (nl < 0 && pos >= s.length) return null;
      const line = nl < 0 ? s.slice(pos) : s.slice(pos, nl);
      return [line.endsWith('\r') ? line.slice(0, -1) : line, nl < 0 ? s.length : nl + 1];
    }
  }
}

/**
 * bufio.Scanner.Scan：入力から区切り方（Split。既定は ScanLines）で 1 つ読む。
 * NewScanner で作っていない（ゼロ値の）Scanner は、本物と同じく、1 回目は false（Err は ErrTooLong）、2 回目は nil の関数を呼んでパニック
 */
function scannerScan(p, ctx) {
  const st = scannerOf(p);
  st.called = true;
  if (st.zero) {
    if (!st.err) { st.err = newError('bufio.Scanner: token too long'); return false; }
    throw ctx.panic('nil', 'bufio.NewScanner で作っていない Scanner は使えません（読む先と区切り方が nil です）',
      'invalid memory address or nil pointer dereference');
  }
  if (st.pending) { st.token = st.pending[0]; st.pending = st.pending.slice(1); return true; }
  if (st.split === null) throw ctx.panic('nil', 'Split に nil を渡した Scanner は使えません（区切り方の関数が nil です）', 'invalid memory address or nil pointer dereference');
  if (st.done) { st.token = null; return false; }
  // 本物の Scanner.Scan と同じ：バッファの中で語を探し、見つからなければ os.Stdin からバッファの空きの分（最初は 4096 バイト）をまとめて読む。
  // そのため、あとから fmt.Scan で読もうとしても、Scanner がもう読んだ分は残っていない
  for (;;) {
    if (st.buf.length > st.start || st.eof) {
      const r = nextToken(st.split, st.buf, st.start, st, st.eof);
      if (!r) { st.done = true; st.token = null; return false; }
      st.start = r[1];
      if (r[0] !== null || r[2] !== undefined) { st.token = r[2] ?? encodeString(r[0]); return true; }
    }
    if (st.eof) { st.done = true; st.token = null; return false; }
    const startB = utf8Len(st.buf.slice(0, st.start));
    let endB = utf8Len(st.buf);
    if (startB > 0 && (endB === st.cap || startB > st.cap / 2)) { st.buf = st.buf.slice(st.start); st.start = 0; endB -= startB; }
    if (endB === st.cap) {
      if (st.cap >= 64 * 1024) {
        // 本物と同じく、止まったあとの Scan は、入力の終わりとしてバッファの残りを 1 つの語として返す
        st.err = newError('bufio.Scanner: token too long');
        st.eof = true; st.token = null; return false;
      }
      st.cap = st.cap === 0 ? 4096 : Math.min(st.cap * 2, 64 * 1024);
    }
    const got = readSource(st, st.cap - endB, ctx);
    if (got === '') st.eof = true;
    else st.buf += got;
  }
}

/** bufio.Scanner.Split：区切り方を決める。Scan のあとに呼ぶと、本物と同じく string の値でパニック */
function scannerSplit(p, f, ctx) {
  const st = scannerOf(p);
  if (st.called) throw stringPanic('Scan を呼んだあとで Split は呼べません（区切り方は最初の Scan の前に決めます）', 'Split called after Scan', ctx);
  if (f !== null && !f.pkgFunc) throw unsupportedSplit(ctx.loc);
  st.split = f?.pkgFunc ?? null;
}

/**
 * bufio.ScanLines・ScanWords・ScanRunes・ScanBytes を利用者が直接呼んだとき（本物と同じ (advance, token, err)。token は data の部分のスライス）
 */
function callSplit(name, data, atEOF) {
  const s = sliceElems(data).map(b => String.fromCharCode(b)).join('');
  const sub = (i, j) => makeSlice(sliceOf(T.uint8), data.array, data.offset + i, j - i, data.cap - i);
  const ret = (adv, tok) => tuple([adv, tok, null]);
  if (atEOF && s.length === 0) return ret(0, null);
  const dropCR = (j) => (j > 0 && s[j - 1] === '\r' ? j - 1 : j);
  switch (name) {
    case 'bufio.ScanBytes': return ret(1, sub(0, 1));
    case 'bufio.ScanRunes': {
      const [r, w] = decodeRune(s, 0);
      const need = s.charCodeAt(0) >= 0xf0 ? 4 : s.charCodeAt(0) >= 0xe0 ? 3 : 2;
      if (r === 0xfffd && w === 1 && !atEOF && s.charCodeAt(0) >= 0xc2 && s.charCodeAt(0) < 0xf5 && s.length < need) return ret(0, null);
      if (r === 0xfffd && w === 1 && s.charCodeAt(0) >= 0x80) return ret(1, byteSlice('\xef\xbf\xbd'));
      return ret(w, sub(0, w));
    }
    case 'bufio.ScanWords': {
      let i = 0;
      for (; i < s.length;) { const [r, w] = decodeRune(s, i); if (!isWordSpace(r)) break; i += w; }
      for (let j = i; j < s.length;) {
        const [r, w] = decodeRune(s, j);
        if (isWordSpace(r)) return ret(j + w, sub(i, j));
        j += w;
      }
      return atEOF && s.length > i ? ret(s.length, sub(i, s.length)) : ret(i, null);
    }
    default: {
      const i = s.indexOf('\n');
      if (i >= 0) return ret(i + 1, sub(0, dropCR(i)));
      return atEOF ? ret(s.length, sub(0, dropCR(s.length))) : ret(0, null);
    }
  }
}

/**
 * strings.Builder の中身（本物の strings/builder.go と同じ動き）。
 * 書くメソッドは、最初に addr（自分の場所）を覚え、写した Builder（addr が自分を指していない）に書くとパニックにする（copyCheck）。
 * buf は append と同じく容量を増やす（容量 8・16・32…）。Grow は 2*cap+n を割り当ての大きさの区分に切り上げる（bytealg.MakeNoZero）
 */
function builderCheck(p, ctx) {
  const b = ptrLoad(p);
  if (b.fields.addr === null) { noteHeapWrite(); b.fields.addr = p; }
  else if (ptrLoad(b.fields.addr) !== b) {
    throw stringPanic('strings.Builder を写した（値をコピーした）あとで書き込もうとしました。Builder は写さずに、ポインタで渡します',
      'strings: illegal use of non-zero Builder copied by value', ctx);
  }
  return b;
}

/** buf の後ろにバイトの列（文字列）を足す（append(b.buf, s...) と同じ容量の増え方） */
function builderAppend(b, bytes) {
  if (!bytes.length) return;
  const s = b.fields.buf;
  const len = s?.len ?? 0, cap = s?.cap ?? 0;
  const newLen = len + bytes.length;
  noteHeapWrite();
  if (s && newLen <= cap) {
    for (let i = 0; i < bytes.length; i++) s.array[s.offset + len + i] = bytes.charCodeAt(i);
    b.fields.buf = makeSlice(s.__g.type, s.array, s.offset, newLen, cap);
    return;
  }
  b.fields.buf = builderRealloc(s, newLen > cap ? growCap(newLen, cap, T.uint8) : cap);
  const t = b.fields.buf;
  for (let i = 0; i < bytes.length; i++) t.array[len + i] = bytes.charCodeAt(i);
  t.len = newLen;
}

/** 容量 cap の新しい配列に、今の buf の中身を写したスライス（長さは今のまま） */
function builderRealloc(s, cap) {
  const len = s?.len ?? 0;
  const arr = makeArray(arrayOf(T.uint8, cap));
  arr.__g.backing = true;
  for (let i = 0; i < len; i++) arr[i] = s.array[s.offset + i];
  return makeSlice(sliceOf(T.uint8), arr, 0, len, cap);
}

function builderMethod(name, args, ctx) {
  const [p, x] = args;
  const read = () => ptrLoad(p).fields.buf;
  switch (name) {
    case 'String': return sliceElems(read()).map(c => String.fromCharCode(c)).join('');
    case 'Len': return read()?.len ?? 0;
    case 'Cap': return read()?.cap ?? 0;
    case 'Reset': { const b = ptrLoad(p); noteHeapWrite(); b.fields.addr = null; b.fields.buf = null; return undefined; }
    case 'Grow': {
      const b = builderCheck(p, ctx);
      if (x < 0) throw stringPanic('strings.Builder の Grow に負の数を渡しました', 'strings.Builder.Grow: negative count', ctx);
      const s = b.fields.buf, len = s?.len ?? 0, cap = s?.cap ?? 0;
      if (cap - len < Number(x)) { noteHeapWrite(); b.fields.buf = builderRealloc(s, roundupsize(2 * cap + Number(x), true)); }
      return undefined;
    }
  }
  const b = builderCheck(p, ctx);
  switch (name) {
    case 'WriteString': builderAppend(b, x); return tuple([x.length, null]);
    case 'Write': { const bs = sliceElems(x).map(c => String.fromCharCode(c)).join(''); builderAppend(b, bs); return tuple([bs.length, null]); }
    case 'WriteByte': builderAppend(b, String.fromCharCode(Number(x))); return null;
    default: { const r = runeToString(x); builderAppend(b, r); return tuple([r.length, null]); }   // WriteRune
  }
}

/** バイトの列（文字列）→ []byte のスライス（長さと容量は同じ） */
function byteSlice(bytes) {
  const arr = makeArray(arrayOf(T.uint8, bytes.length), [...bytes].map(c => c.charCodeAt(0)));
  arr.__g.backing = true;
  return makeSlice(sliceOf(T.uint8), arr, 0, bytes.length, bytes.length);
}

/**
 * bufio.Reader の中の状態（本物の bufio.Reader と同じ）：b はバッファの buf[0:w]（バイトの列）、r は読んだ位置、
 * err は読む先から受け取ってまだ返していないエラー、lastByte・lastRuneSize は UnreadByte・UnreadRune のための前の読み方
 */
const newReaderState = (src) => ({ zero: false, src, b: '', r: 0, err: null, lastByte: -1, lastRuneSize: -1 });
const READER_SIZE = 4096;

/** NewReader で作った Reader の状態（ゼロ値の Reader は、本物では読む先が nil なので、nil のポインタの参照のパニックにする） */
function readerOf(p, ctx) {
  const st = scannerOf(p);
  if (st.zero) {
    throw ctx.panic('nil', 'bufio.NewReader で作っていない Reader は使えません（読む先が nil です）', 'invalid memory address or nil pointer dereference');
  }
  return st;
}

/** 本物の fill：読んだ分を先頭に寄せ、バッファの空き（4096 バイトまで）を読む先から 1 回読む。何も読めなければ err を io.EOF にする */
function readerFill(st, ctx) {
  if (st.r > 0) { st.b = st.b.slice(st.r); st.r = 0; }
  const got = readSource(st, READER_SIZE - st.b.length, ctx);
  if (got === '') st.err = strconvSentinel(ctx.rt, 'io.EOF');
  else st.b += encodeString(got);
}

/** 本物の readErr：まだ返していないエラーを返し、消す */
const readerErr = (st) => { const e = st.err; st.err = null; return e; };

/**
 * 本物の ReadSlice：delim まで（delim を含めて）のバイトの列と、エラー（入力の終わりなら残り全部と io.EOF。
 * バッファがいっぱいになっても delim がなければ、バッファ全部と 'full'（本物の bufio.ErrBufferFull））
 */
function readerReadSlice(st, delim, ctx) {
  const d = String.fromCharCode(delim);
  let s = 0, line, err = null;
  for (;;) {
    const i = st.b.indexOf(d, st.r + s);
    if (i >= 0) { line = st.b.slice(st.r, i + 1); st.r = i + 1; break; }
    if (st.err) { line = st.b.slice(st.r); st.r = st.b.length; err = readerErr(st); break; }
    if (st.b.length - st.r >= READER_SIZE) { line = st.b.slice(st.r); st.r = st.b.length; err = 'full'; break; }
    s = st.b.length - st.r;
    readerFill(st, ctx);
  }
  if (line.length > 0) { st.lastByte = line.charCodeAt(line.length - 1); st.lastRuneSize = -1; }
  return [line, err];
}

/** 本物の collectFragments：バッファがいっぱいになっても続けて、delim まで（入力の終わりまで）読む（ReadString・ReadBytes） */
function readerCollect(st, delim, ctx) {
  let out = '';
  for (;;) {
    const [line, err] = readerReadSlice(st, delim, ctx);
    out += line;
    if (err !== 'full') return [out, err];
  }
}

/** bufio.Reader のメソッド（本物の bufio/bufio.go と同じ動き） */
function readerMethod(name, args, ctx) {
  const st = readerOf(args[0], ctx);
  switch (name) {
    case 'ReadString': { const [s, err] = readerCollect(st, Number(args[1]), ctx); return tuple([s, err]); }
    case 'ReadBytes': { const [s, err] = readerCollect(st, Number(args[1]), ctx); return tuple([byteSlice(s), err]); }
    case 'ReadByte': {
      st.lastRuneSize = -1;
      while (st.r === st.b.length) {
        if (st.err) return tuple([0, readerErr(st)]);
        readerFill(st, ctx);
      }
      const c = st.b.charCodeAt(st.r++);
      st.lastByte = c;
      return tuple([c, null]);
    }
    case 'ReadRune': {
      // 1 文字の UTF-8 がそろうまで読む（本物は utf8.FullRune で確かめる。そろわないまま入力が終われば、あるだけで読む）
      while (st.r + 4 > st.b.length && !fullRune(st.b, st.r) && !st.err && st.b.length - st.r < READER_SIZE) readerFill(st, ctx);
      st.lastRuneSize = -1;
      if (st.r === st.b.length) return tuple([0, 0, readerErr(st)]);
      const [r, w] = decodeRune(st.b, st.r);
      st.r += w;
      st.lastByte = st.b.charCodeAt(st.r - 1);
      st.lastRuneSize = w;
      return tuple([r, w, null]);
    }
    case 'UnreadByte': {
      if (st.lastByte < 0 || (st.r === 0 && st.b.length > 0)) return strconvSentinel(ctx.rt, 'bufio.ErrInvalidUnreadByte');
      const c = String.fromCharCode(st.lastByte);
      if (st.r > 0) { st.r--; st.b = st.b.slice(0, st.r) + c + st.b.slice(st.r + 1); } else st.b = c;
      st.lastByte = -1;
      st.lastRuneSize = -1;
      return null;
    }
    case 'UnreadRune': {
      if (st.lastRuneSize < 0 || st.r < st.lastRuneSize) return strconvSentinel(ctx.rt, 'bufio.ErrInvalidUnreadRune');
      st.r -= st.lastRuneSize;
      st.lastByte = -1;
      st.lastRuneSize = -1;
      return null;
    }
    default: {   // ReadLine：行の終わりの \n（\r\n）を除いた 1 行。長い行（バッファ 4096 バイトより長い）は分けて、isPrefix を true にする
      let [line, err] = readerReadSlice(st, 10, ctx);
      if (err === 'full') {
        if (line.length > 0 && line.charCodeAt(line.length - 1) === 13) { st.r--; line = line.slice(0, -1); }
        return tuple([byteSlice(line), true, null]);
      }
      if (line.length === 0) return tuple([err ? null : byteSlice(line), false, err]);
      if (line.endsWith('\n')) line = line.slice(0, line.length > 1 && line.charCodeAt(line.length - 2) === 13 ? -2 : -1);
      return tuple([byteSlice(line), false, null]);
    }
  }
}

/**
 * 本物の utf8.FullRune：位置 i からのバイトの列が、1 文字の UTF-8（か、正しくない列）として完結しているか。
 * 読む先（os.Stdin・strings.Reader）は文字の途中で切らないので、先頭のバイトが示す長さがそろっているかだけを見る
 */
function fullRune(b, i) {
  const c = b.charCodeAt(i);
  return b.length - i >= (c < 0xc2 ? 1 : c < 0xe0 ? 2 : c < 0xf0 ? 3 : c < 0xf5 ? 4 : 1);
}

/**
 * パッケージの関数を呼ぶ
 * @param {string} name 'fmt.Println' など
 */
/** container/list の動き（golist.js）。nil のポインタの指す先を読むと、本物と同じ nil の参照の panic */
const listOf = (ctx) => listOps({ element: LIST_ELEMENT, list: LIST_LIST },
  () => ctx.panic('nil', 'nil のポインタの指す先を読もうとしました（ポインタが nil です）', 'invalid memory address or nil pointer dereference'));

export function callPackage(name, args, ctx) {
  if (name.startsWith('container/list.') && name !== 'container/list.New') {
    const [recv, ...rest] = args;
    return listOf(ctx)[name.slice('container/list.'.length)](recv, ...rest);
  }
  switch (name) {
    // ── fmt ──
    case 'fmt.Println': { const s = sprintln(anyArgs(args[0]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Print': { const s = sprint(anyArgs(args[0]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Printf': { const s = sprintf(args[0], anyArgs(args[1]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Sprintf': return sprintf(args[0], anyArgs(args[1]), ctx);
    case 'fmt.Sprint': return sprint(anyArgs(args[0]), ctx);
    case 'fmt.Sprintln': return sprintln(anyArgs(args[0]), ctx);
    case 'fmt.Errorf': return errorf(args, ctx);
    case 'fmt.Fprintln': return fwrite(args[0], sprintln(anyArgs(args[1]), ctx), ctx);
    case 'fmt.Fprint': return fwrite(args[0], sprint(anyArgs(args[1]), ctx), ctx);
    case 'fmt.Fprintf': return fwrite(args[0], sprintf(args[1], anyArgs(args[2]), ctx), ctx);
    case 'fmt.Scan': return scan(args, ctx, false);
    case 'fmt.Scanln': return scan(args, ctx, true);

    // ── strings ──
    case 'strings.Contains': return args[0].includes(args[1]);
    case 'strings.HasPrefix': return args[0].startsWith(args[1]);
    case 'strings.HasSuffix': return args[0].endsWith(args[1]);
    case 'strings.Index': return args[0].indexOf(args[1]);
    case 'strings.Count': {
      const [s, sub] = args;
      if (sub === '') { let n = 0; for (let i = 0; i < s.length; i += decodeRune(s, i)[1]) n++; return n + 1; }
      return s.split(sub).length - 1;
    }
    case 'strings.ToUpper': return mapCase(args[0], true);
    case 'strings.ToLower': return mapCase(args[0], false);
    case 'strings.TrimSpace': {
      let a = 0, b = args[0].length;
      while (a < b && isSpace(args[0].charCodeAt(a))) a++;
      while (b > a && isSpace(args[0].charCodeAt(b - 1))) b--;
      return args[0].slice(a, b);
    }
    case 'strings.Repeat': {
      // 本物は panic("strings: negative Repeat count")（値は string。runtime error: は付かない）
      if (args[1] < 0) throw stringPanic('strings.Repeat の回数が負の数です', 'strings: negative Repeat count', ctx);
      return args[0].repeat(Number(args[1]));
    }
    case 'strings.Replace': {
      const [s, from, to, n] = args;
      if (n < 0) return s.split(from).join(to);
      let out = s, k = 0, pos = 0, res = '';
      while (k < n) {
        const i = out.indexOf(from, pos);
        if (i < 0) break;
        res += out.slice(pos, i) + to;
        pos = i + from.length;
        k++;
      }
      return res + out.slice(pos);
    }
    case 'strings.ReplaceAll': return args[0].split(args[1]).join(args[2]);
    case 'strings.Split': {
      const [s, sep] = args;
      if (sep === '') {
        const out = [];
        for (let i = 0; i < s.length;) { const n = decodeRune(s, i)[1]; out.push(s.slice(i, i + n)); i += n; }
        return stringSlice(out);
      }
      return stringSlice(s.split(sep));
    }
    case 'strings.Fields': {
      const out = [];
      let cur = '';
      for (let i = 0; i < args[0].length; i++) {
        const c = args[0].charCodeAt(i);
        if (isSpace(c)) { if (cur) out.push(cur); cur = ''; } else cur += args[0][i];
      }
      if (cur) out.push(cur);
      return stringSlice(out);
    }
    case 'strings.Join': return sliceElems(args[0]).join(args[1]);
    case 'strings.LastIndex': return args[0].lastIndexOf(args[1]);
    case 'strings.TrimPrefix': return args[0].startsWith(args[1]) ? args[0].slice(args[1].length) : args[0];
    case 'strings.TrimSuffix': return args[1] !== '' && args[0].endsWith(args[1]) ? args[0].slice(0, args[0].length - args[1].length) : args[0];
    case 'strings.Trim': return trimCutset(args[0], args[1], true, true);
    case 'strings.TrimLeft': return trimCutset(args[0], args[1], true, false);
    case 'strings.TrimRight': return trimCutset(args[0], args[1], false, true);
    case 'strings.SplitN': {
      const [s, sep] = args;
      const n = Number(args[2]);
      if (n === 0) return null;
      if (n < 0) return callPackage('strings.Split', [s, sep], ctx);
      const out = [];
      if (sep === '') {
        const rs = runesOf(s);
        for (let k = 0; k < rs.length; k++) {
          if (out.length === n - 1) { out.push(s.slice(rs[k][1])); break; }
          out.push(s.slice(rs[k][1], rs[k][2]));
        }
        return stringSlice(out);
      }
      let pos = 0;
      while (out.length < n - 1) {
        const i = s.indexOf(sep, pos);
        if (i < 0) break;
        out.push(s.slice(pos, i));
        pos = i + sep.length;
      }
      out.push(s.slice(pos));
      return stringSlice(out);
    }
    case 'strings.EqualFold': {
      const a = runesOf(args[0]), b = runesOf(args[1]);
      return a.length === b.length && a.every(([r], i) => foldEq(r, b[i][0]));
    }
    case 'strings.IndexByte': return args[0].indexOf(String.fromCharCode(Number(args[1])));
    case 'strings.ContainsRune': {
      const r = Number(args[1]);
      return runesOf(args[0]).some(([x]) => x === r);   // 不正なバイトは U+FFFD として数える（本物と同じ）
    }
    case 'strings.Title': {
      let prev = 32, out = '';
      for (const [r, i, j] of runesOf(args[0])) {
        out += isTitleSep(prev) ? titleRune(r, args[0].slice(i, j)) : args[0].slice(i, j);
        prev = r;
      }
      return out;
    }

    case 'strings.Builder.WriteString': case 'strings.Builder.Write': case 'strings.Builder.WriteByte': case 'strings.Builder.WriteRune':
    case 'strings.Builder.String': case 'strings.Builder.Len': case 'strings.Builder.Cap': case 'strings.Builder.Reset': case 'strings.Builder.Grow':
      return builderMethod(name.slice('strings.Builder.'.length), args, ctx);

    // ── math/rand・math/rand/v2（ADR-014） ──
    case 'math/rand.NewSource': {
      const st = makeStruct(RAND_RNGSOURCE);
      randState.set(st, new RngSource(BigInt(args[0])));
      return box(ptrTo(st), pointerTo(RAND_RNGSOURCE));
    }
    case 'math/rand.New': {
      const r = makeStruct(RAND_RAND);
      randState.set(r, new RandV1(randSource(args[0], RAND_RNGSOURCE, ctx)));
      return ptrTo(r);
    }
    case 'math/rand/v2.NewPCG': {
      const st = makeStruct(RAND_V2_PCG);
      randState.set(st, new PCG(BigInt(args[0]), BigInt(args[1])));
      return ptrTo(st);
    }
    case 'math/rand/v2.New': {
      const r = makeStruct(RAND_V2_RAND);
      randState.set(r, new RandV2(randSource(args[0], RAND_V2_PCG, ctx)));
      return ptrTo(r);
    }
    case 'math/rand.Seed': return undefined;   // Go 1.24 から何もしない（本物の randseednop）
    case 'math/rand.rngSource.Int63': return norm(randOf(args[0], ctx).int63());
    case 'math/rand.rngSource.Uint64': return norm(randOf(args[0], ctx).uint64());
    case 'math/rand.rngSource.Seed': randOf(args[0], ctx).seed(BigInt(args[1])); return undefined;
    case 'math/rand.Rand.Seed': randOf(args[0], ctx).seed(BigInt(args[1])); return undefined;
    case 'math/rand/v2.PCG.Seed': randOf(args[0], ctx).seed(BigInt(args[1]), BigInt(args[2])); return undefined;
    case 'math/rand/v2.PCG.Uint64': return norm(randOf(args[0], ctx).uint64());
    case 'math/rand/v2.N': return randN(globalRand(ctx).v2, 'N', args[0], ctx);

    // ── bufio ──
    case 'bufio.NewScanner': {
      const sc = makeStruct(BUFIO_SCANNER);
      scannerState.set(sc, newScannerState(false, readerSource(args[0], ctx)));
      return ptrTo(sc);
    }
    case 'bufio.NewReader': {
      const r = makeStruct(BUFIO_READER);
      scannerState.set(r, newReaderState(readerSource(args[0], ctx)));
      return ptrTo(r);
    }
    case 'strings.NewReader': {
      return ptrTo(makeStruct(STRINGS_READER, { s: args[0], i: 0, prevRune: -1 }));
    }
    case 'strings.Reader.Len': case 'strings.Reader.Size': case 'strings.Reader.Read': case 'strings.Reader.ReadByte': case 'strings.Reader.ReadRune':
      return stringsReaderMethod(name.slice('strings.Reader.'.length), args, ctx);
    case 'os.File.Read': return fileRead(args[1], ctx);
    case 'os.File.Write': return fwrite(box(args[0], pointerTo(OS_FILE)), sliceElems(args[1]).map(c => String.fromCharCode(c)).join(''), ctx);
    case 'os.File.WriteString': return fwrite(box(args[0], pointerTo(OS_FILE)), args[1], ctx);
    case 'log.New': {
      writerSink(args[0], ctx);   // 書けない出し先は、作るときに断る
      return ptrTo(makeStruct(LOG_LOGGER, { prefix: args[1], flag: args[2], out: args[0] }));
    }
    case 'log.Default': return stdLogger(ctx.rt);
    case 'time.Duration.String': case 'time.Duration.Seconds': case 'time.Duration.Minutes': case 'time.Duration.Hours':
    case 'time.Duration.Milliseconds': case 'time.Duration.Microseconds': case 'time.Duration.Nanoseconds':
      return durationMethod(name.slice('time.Duration.'.length), BigInt(args[0]));
    case 'time.Time.String': return timeString(timeOf(args[0]));
    case 'time.Time.IsZero': { const t = timeOf(args[0]); return BigInt(t.fields.wall) === 0n && BigInt(t.fields.ext) === 0n; }
    case 'bufio.ScanLines': case 'bufio.ScanWords': case 'bufio.ScanRunes': case 'bufio.ScanBytes': return callSplit(name, args[0], args[1]);
    case 'bufio.Scanner.Scan': return scannerScan(args[0], ctx);
    case 'bufio.Scanner.Text': return scannerOf(args[0]).token ?? '';
    case 'bufio.Scanner.Bytes': { const t = scannerOf(args[0]).token; return t === null ? null : byteSlice(t); }
    case 'bufio.Scanner.Split': return scannerSplit(args[0], args[1], ctx);
    case 'bufio.Reader.ReadString': case 'bufio.Reader.ReadBytes': case 'bufio.Reader.ReadByte': case 'bufio.Reader.ReadRune':
    case 'bufio.Reader.UnreadByte': case 'bufio.Reader.UnreadRune': case 'bufio.Reader.ReadLine':
      return readerMethod(name.slice('bufio.Reader.'.length), args, ctx);
    case 'bufio.Scanner.Err': return scannerOf(args[0]).err;

    // ── strconv ──
    case 'strconv.Itoa': return String(args[0]);
    case 'strconv.Atoi': case 'strconv.ParseInt': {
      const [s, base, bits] = name === 'strconv.Atoi' ? [args[0], 10, 0] : [args[0], Number(args[1]), Number(args[2])];
      const r = parseInt(s, base, bits);
      return tuple([norm(r.n), r.why ? numError(name, s, r, ctx) : null]);
    }
    case 'strconv.ParseFloat': {
      const r = parseFloat(args[0], Number(args[1]));
      return tuple([r.f, r.why ? numError(name, args[0], r, ctx) : null]);
    }
    case 'strconv.ParseBool': {
      const b = parseBool(args[0]);
      return tuple([b === true, b === null ? numError(name, args[0], { why: 'syntax' }, ctx) : null]);
    }
    case 'strconv.FormatInt': {
      const base = Number(args[1]);
      if (base < 2 || base > 36) {
        throw stringPanic(`strconv.FormatInt の基数は 2〜36 です（${base} は使えません）`, 'strconv: illegal AppendInt/FormatInt base', ctx);
      }
      return BigInt(args[0]).toString(base);
    }
    case 'strconv.FormatFloat': return formatFloat(args[0], String.fromCharCode(Number(args[1])), Number(args[2]), Number(args[3]));
    case 'strconv.Quote': return quoteString(args[0]);
    case 'strconv.NumError.Error': {
      const e = ptrLoad(args[0]).fields;
      // Err が nil（ゼロ値の NumError）：本物は e.Err.Error() で nil の参照の panic
      if (e.Err === null) throw ctx.panic('nil', 'Err が nil の strconv.NumError の Error() を呼びました（Err の Error() を呼べません）', 'invalid memory address or nil pointer dereference');
      return `strconv.${e.Func}: parsing ${quoteString(e.Num)}: ${errorMessage(e.Err, ctx)}`;
    }
    case 'strconv.NumError.Unwrap': return ptrLoad(args[0]).fields.Err;

    // ── math ──
    case 'math.Sqrt': return Math.sqrt(args[0]);
    case 'math.Pow': return Math.pow(args[0], args[1]);
    case 'math.Abs': return Math.abs(args[0]);
    case 'math.Floor': return Math.floor(args[0]);
    case 'math.Ceil': return Math.ceil(args[0]);
    case 'math.Trunc': return Math.trunc(args[0]);
    case 'math.Round': return Math.sign(args[0]) * Math.round(Math.abs(args[0]));   // 0.5 は 0 から遠い方へ（JS の Math.round とは負の数で違う）
    case 'math.Max': return Number.isNaN(args[0]) || Number.isNaN(args[1]) ? NaN : Math.max(args[0], args[1]);
    case 'math.Min': return Number.isNaN(args[0]) || Number.isNaN(args[1]) ? NaN : Math.min(args[0], args[1]);
    case 'math.Mod': return args[0] % args[1];
    case 'math.Log': return Math.log(args[0]);
    case 'math.Sin': return Math.sin(args[0]);
    case 'math.Cos': return Math.cos(args[0]);
    case 'math.Hypot': return Math.hypot(args[0], args[1]);
    case 'math.Inf': return args[0] >= 0 ? Infinity : -Infinity;
    case 'math.IsNaN': return Number.isNaN(args[0]);
    case 'math.NaN': return NaN;

    // ── errors・os ──
    case 'errors.New': return newError(args[0]);
    case 'errors.Unwrap': return args[0] === null ? null : (unwrapError(args[0], ctx, true)?.one ?? null);
    case 'errors.As': {
      const [err, target] = args;
      if (target === null) throw stringPanic('errors.As の 2 つ目の引数が nil です', 'errors: target cannot be nil', ctx);
      if (!isPointer(target.t) || target.v === null) {
        throw stringPanic('errors.As の 2 つ目の引数は、nil でないポインタにします', 'errors: target must be a non-nil pointer', ctx);
      }
      const et = under(target.t).elem;
      if (!isIface(et) && missingMethod(et, ERROR) !== null) {
        throw stringPanic('errors.As の 2 つ目の引数は、インターフェースか error を満たす型を指すポインタにします',
          'errors: *target must be interface or implement error', ctx);
      }
      return err !== null && errorAs(err, target, et, ctx);
    }
    case 'errors.Join': {
      const list = sliceElems(args[0]).filter(e => e !== null);
      if (!list.length) return null;
      return box({ __type__: 'GoError', msg: list.map(e => errorMessage(e, ctx)).join('\n'), wrappedList: list }, JOIN_ERROR);
    }
    case 'errors.Is': {
      const [err, target] = args;
      if (err === null || target === null) return err === target;
      return errorIs(err, target, comparable(target.t), ctx);
    }
    case 'os.Exit': throw new ExitSignal(Number(args[0]));

    // ── cmp・slices（総称関数。値の型は検査が決めている） ──
    case 'cmp.Compare': return cmpCompare(args[0], args[1]);
    case 'cmp.Less': return cmpCompare(args[0], args[1]) < 0;
    case 'slices.Sort': {
      const s = args[0];
      if (!s || s.len < 2) return undefined;
      const part = s.array.slice(s.offset, s.offset + s.len).sort(cmpCompare);
      noteHeapWrite();
      part.forEach((v, i) => { s.array[s.offset + i] = v; });
      return undefined;
    }
    case 'slices.SortFunc': {
      // 本物の pdqsortCmpFunc（sort.Slice と同じ並べ方で、比べる関数を呼ぶ順も同じ）
      const s = args[0], f = args[1];
      const n = s ? s.len : 0;
      const at = (i) => s.array[s.offset + i];
      pdqsort({ less: (i, j) => Number(ctx.callFunc(f, [at(i), at(j)])) < 0, swap: (i, j) => swapElems(s, i, j) }, 0, n, bitsLen(n));
      return undefined;
    }
    case 'slices.Contains': return slicesIndex(args[0], args[1]) >= 0;
    case 'slices.Index': return slicesIndex(args[0], args[1]);
    case 'slices.Max': case 'slices.Min': {
      const xs = sliceElems(args[0]);
      if (!xs.length) throw stringPanic(`${name} に空のスライスを渡しました（最大・最小がありません）`, `${name}: empty list`, ctx);
      const sign = name === 'slices.Max' ? 1 : -1;
      // 本物と同じく、NaN があれば NaN
      return xs.reduce((m, x) => (Number.isNaN(m) ? m : Number.isNaN(x) || sign * cmpCompare(x, m) > 0 ? x : m));
    }
    case 'slices.Reverse': {
      const s = args[0];
      for (let i = 0, j = (s ? s.len : 0) - 1; i < j; i++, j--) swapElems(s, i, j);
      return undefined;
    }
    case 'slices.Equal': {
      const a = sliceElems(args[0]), b = sliceElems(args[1]);
      return a.length === b.length && a.every((x, i) => valuesEqual(x, b[i]));
    }
    // ── maps（P8-006。イテレーターを返す・受け取るものは interpreter.js の iterStd） ──
    case 'maps.Clone': {
      const m = args[0];
      if (m === null) return null;
      const c = makeMap(m.__g.type);
      m.items.forEach(it => mapSet(c, it.k, copyValue(it.v)));
      return c;
    }
    case 'maps.Copy': {
      const [dst, src] = args;
      for (const it of src ? [...src.items] : []) {
        if (dst === null) throw ctx.panic('nil-map', 'nil の map（make で作っていない map）に書き込もうとしました', 'assignment to entry in nil map');
        mapSet(dst, it.k, copyValue(it.v));
      }
      return undefined;
    }
    case 'maps.DeleteFunc': {
      const [m, del] = args;
      for (const it of m ? [...m.items] : []) {
        if (mapGet(m, it.k) === undefined) continue;
        if (ctx.callFunc(del, [it.k, mapGet(m, it.k)])) mapDelete(m, it.k);
      }
      return undefined;
    }
    case 'maps.Equal': {
      const [a, b] = args;
      const ai = a ? a.items : [], bl = b ? b.items.length : 0;
      if (ai.length !== bl) return false;
      return ai.every(it => { const w = mapGet(b, it.k); return w !== undefined && valuesEqual(it.v, w); });
    }
    case 'slices.BinarySearch': {
      // 本物と同じく、target 以上の最初の位置と、そこが target と等しいか
      const xs = sliceElems(args[0]), t = args[1];
      let lo = 0, hi = xs.length;
      while (lo < hi) {
        const h = (lo + hi) >>> 1;
        if (cmpCompare(xs[h], t) < 0) lo = h + 1;
        else hi = h;
      }
      return tuple([lo, lo < xs.length && cmpCompare(xs[lo], t) === 0]);
    }

    // ── sort ──
    case 'sort.Ints': case 'sort.Strings': case 'sort.Float64s': {
      const s = args[0];
      if (!s) return undefined;
      const part = s.array.slice(s.offset, s.offset + s.len);
      part.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      noteHeapWrite();
      part.forEach((v, i) => { s.array[s.offset + i] = v; });
      return undefined;
    }

    case 'sort.Slice': case 'sort.SliceStable': {
      const s = swapperSlice(args[0], ctx);
      const less = args[1];
      const data = {
        less: (i, j) => ctx.callFunc(less, [i, j]),
        swap: (i, j) => swapElems(s, i, j),
      };
      if (name === 'sort.Slice') pdqsort(data, 0, s.len, bitsLen(s.len));
      else stable(data, s.len);
      return undefined;
    }
    case 'sort.Sort': case 'sort.Stable': {
      const iv = args[0];
      const n = Number(ctx.callIfaceMethod(iv, 'Len', []));
      const data = ifaceData(iv, ctx);
      if (name === 'sort.Stable') stable(data, n);
      else if (n > 1) pdqsort(data, 0, n, bitsLen(n));
      return undefined;
    }
    // ── container/heap（ADR-013。並べ方は本物の写し goheap.js） ──
    case 'container/heap.Init': heap.init(heapData(args[0], ctx)); return undefined;
    case 'container/heap.Push': heap.push(heapData(args[0], ctx), args[1]); return undefined;
    case 'container/heap.Pop': return heap.pop(heapData(args[0], ctx));
    case 'container/heap.Remove': return heap.remove(heapData(args[0], ctx), Number(args[1]));
    case 'container/heap.Fix': heap.fix(heapData(args[0], ctx), Number(args[1])); return undefined;

    // ── container/list（ADR-015）：本物の list.go の写し（golist.js）。メソッドの最初の引数はレシーバ（ポインタ） ──
    case 'container/list.New': return listOf(ctx).New();
    case 'sort.IsSorted': {
      // 本物と同じく、後ろから Less(i, i-1) を調べる
      const iv = args[0];
      const n = Number(ctx.callIfaceMethod(iv, 'Len', []));
      for (let i = n - 1; i > 0; i--) if (ctx.callIfaceMethod(iv, 'Less', [i, i - 1])) return false;
      return true;
    }
    case 'sort.Reverse': {
      // 本物は &reverse{data}（%T は *sort.reverse）
      const r = makeStruct(SORT_REVERSE);
      r.fields.Interface = args[0];
      return box(ptrTo(r), pointerTo(SORT_REVERSE));
    }
    case 'sort.reverse.Less': {
      const r = isGoPtr(args[0]) ? ptrLoad(args[0]) : args[0];
      return ctx.callIfaceMethod(r.fields.Interface, 'Less', [args[2], args[1]]);
    }
    case 'sort.IntSlice.Len': case 'sort.StringSlice.Len': case 'sort.Float64Slice.Len': return args[0] ? args[0].len : 0;
    case 'sort.IntSlice.Less': case 'sort.StringSlice.Less': case 'sort.Float64Slice.Less': {
      const s = args[0], i = Number(args[1]), j = Number(args[2]);
      if (!s || i < 0 || j < 0 || i >= s.len || j >= s.len) throw indexPanic(s, i < 0 || i >= (s?.len ?? 0) ? i : j, ctx);
      const x = s.array[s.offset + i], y = s.array[s.offset + j];
      // Float64Slice は NaN を小さい側に置く
      return x < y || (name === 'sort.Float64Slice.Less' && Number.isNaN(x) && !Number.isNaN(y));
    }
    case 'sort.IntSlice.Swap': case 'sort.StringSlice.Swap': case 'sort.Float64Slice.Swap': {
      const s = args[0], i = Number(args[1]), j = Number(args[2]);
      if (!s || i < 0 || j < 0 || i >= s.len || j >= s.len) throw indexPanic(s, i < 0 || i >= (s?.len ?? 0) ? i : j, ctx);
      swapElems(s, i, j);
      return undefined;
    }

    // ── unicode ──
    case 'unicode.IsUpper': { const c = String.fromCodePoint(Number(args[0])); return c !== c.toLowerCase() && c === c.toUpperCase(); }
    case 'unicode.IsLower': { const c = String.fromCodePoint(Number(args[0])); return c !== c.toUpperCase() && c === c.toLowerCase(); }
    case 'unicode.IsLetter': return /\p{L}/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.IsDigit': return /\p{Nd}/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.IsSpace': return /\s/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.ToUpper': return String.fromCodePoint(Number(args[0])).toUpperCase().codePointAt(0);
    case 'unicode.ToLower': return String.fromCodePoint(Number(args[0])).toLowerCase().codePointAt(0);
  }
  if (name.startsWith('math/rand.Rand.')) return randMethod(randOf(args[0], ctx), name.slice('math/rand.Rand.'.length), args.slice(1), ctx, 1);
  if (name.startsWith('math/rand/v2.Rand.')) return randMethod(randOf(args[0], ctx), name.slice('math/rand/v2.Rand.'.length), args.slice(1), ctx, 2);
  if (name.startsWith('math/rand/v2.')) return randMethod(globalRand(ctx).v2, name.slice('math/rand/v2.'.length), args, ctx, 2);
  if (name.startsWith('math/rand.')) return randMethod(globalRand(ctx).v1, name.slice('math/rand.'.length), args, ctx, 1);
  if (name.startsWith('log.Logger.')) return logCall(name.slice('log.Logger.'.length), args[0], args.slice(1), ctx);
  if (name.startsWith('log.')) return logCall(name.slice('log.'.length), stdLogger(ctx.rt), args, ctx);
  throw ctx.panic('other', `${name} はまだ対応していません`, `${name} is not supported yet`);
}

// ── math/rand・math/rand/v2（ADR-014）：乱数の状態は箱の外（randState）に持ち、画面にも値の JSON にも出さない ──

const randState = new WeakMap();

/** *rand.Rand・*rand.PCG などの指す箱の乱数。rand.New で作っていない（ゼロ値の）箱は、本物と同じく nil の参照の panic */
function randOf(p, ctx) {
  const st = p === null ? undefined : randState.get(ptrLoad(p));
  if (!st) throw ctx.panic('nil', 'rand.New・rand.NewSource・rand.NewPCG で作っていない乱数は使えません（中身が nil です）', 'invalid memory address or nil pointer dereference');
  return st;
}

/** rand.New(src) の src：rand.NewSource（v2 は rand.NewPCG）で作ったものだけ。自分で書いた Source は「まだ対応していません」 */
function randSource(iv, t, ctx) {
  if (iv === null) throw ctx.panic('nil', 'rand.New に nil を渡しました', 'invalid memory address or nil pointer dereference');
  if (iv.t !== pointerTo(t) && !(isPointer(iv.t) && under(iv.t).elem === t)) throw unsupportedRandSource(ctx.loc);
  return randOf(iv.v, ctx);
}

/** 種を決めない関数の乱数（実行ごとの種 rt.randSeed から、最初に使うときに作る） */
const globalRand = (ctx) => (ctx.rt.globalRands ??= globalRands(ctx.rt.randSeed));

/** 本物と同じ panic("invalid argument to Intn")（値は文字列） */
const randArgPanic = (method, ctx) => ctx.stringPanic(`rand の ${method} には 1 以上の数を渡します`, `invalid argument to ${method}`);

function randN(r, method, n, ctx) {
  const b = BigInt(n);
  if (b <= 0n) throw randArgPanic(method, ctx);
  return norm(r.uint64n(b));
}

/** v1・v2 の取り出し方のメソッド（パッケージの関数も、同じ名前のメソッドを種を決めない乱数で呼ぶ） */
function randMethod(r, m, args, ctx, v) {
  const n = () => BigInt(args[0]);
  const positive = (method) => { if (n() <= 0n) throw randArgPanic(method, ctx); return n(); };
  const perm = (count) => {
    if (count < 0) throw ctx.panic('other', 'make の長さが負の数です（Perm に負の数を渡しました）', 'makeslice: len out of range');
    const xs = r.perm(count);
    const arr = makeArray(arrayOf(T.int, xs.length), xs);
    arr.__g.backing = true;
    return makeSlice(sliceOf(T.int), arr, 0, xs.length, xs.length);
  };
  const shuffle = () => {
    if (n() < 0n) throw randArgPanic('Shuffle', ctx);
    r.shuffle(Number(args[0]), (i, j) => { ctx.callFunc(args[1], [i, j]); });
    return undefined;
  };
  if (v === 1) {
    switch (m) {
      case 'Int63': return norm(r.int63());
      case 'Uint32': return norm(r.uint32());
      case 'Uint64': return norm(r.uint64());
      case 'Int31': return norm(r.int31());
      case 'Int': return norm(r.int());
      case 'Int63n': return norm(r.int63n(positive('Int63n')));
      case 'Int31n': return norm(r.int31n(positive('Int31n')));
      case 'Intn': return norm(r.intn(positive('Intn')));
      case 'Float64': return r.float64();
      case 'Float32': return r.float32();
      case 'Perm': return perm(Number(args[0]));
      case 'Shuffle': return shuffle();
    }
  } else {
    switch (m) {
      case 'Int64': return norm(r.int64());
      case 'Uint32': return norm(r.uint32());
      case 'Uint64': return norm(r.uint64());
      case 'Int32': return norm(r.int32());
      case 'Int': return norm(r.int());
      case 'Uint': return norm(r.uint());
      case 'Int64N': case 'Int32N': case 'IntN': return randN(r, m, args[0], ctx);
      case 'Uint64N': case 'Uint32N': case 'UintN': {
        if (n() === 0n) throw randArgPanic(m, ctx);
        return norm(r.uint64n(n()));
      }
      case 'Float64': return r.float64();
      case 'Float32': return r.float32();
      case 'Perm': return perm(Number(args[0]));
      case 'Shuffle': return shuffle();
    }
  }
  throw ctx.panic('other', `rand.${m} はまだ対応していません`, `rand.${m} is not supported yet`);
}

/** sort.Interface の値の Less・Swap を、並べ方（gosort.js）に渡す形にする */
function ifaceData(iv, ctx) {
  return {
    less: (i, j) => ctx.callIfaceMethod(iv, 'Less', [i, j]),
    swap: (i, j) => { ctx.callIfaceMethod(iv, 'Swap', [i, j]); },
  };
}

/** heap.Interface の値のメソッドを、goheap.js に渡す形にする（どれも利用者のメソッドを呼ぶ） */
function heapData(iv, ctx) {
  if (iv === null) throw ctx.panic('nil', 'nil の heap.Interface は使えません', 'invalid memory address or nil pointer dereference');
  return {
    len: () => Number(ctx.callIfaceMethod(iv, 'Len', [])),
    less: (i, j) => ctx.callIfaceMethod(iv, 'Less', [i, j]),
    swap: (i, j) => { ctx.callIfaceMethod(iv, 'Swap', [i, j]); },
    push: (x) => { ctx.callIfaceMethod(iv, 'Push', [x]); },
    pop: () => ctx.callIfaceMethod(iv, 'Pop', []) ?? null,
  };
}

/** sort.IntSlice などの Less・Swap に範囲の外の番号を渡したとき（本物と同じ index out of range） */
function indexPanic(s, i, ctx) {
  const len = s?.len ?? 0;
  return ctx.panic('index', `添字 ${i} は範囲の外です（長さは ${len} なので、使える添字は 0〜${len - 1} です）`, `index out of range [${i}] with length ${len}`);
}

/** cmp.Compare（NaN はどの数よりも小さく、NaN どうしは等しい） */
export function cmpCompare(x, y) {
  const xn = typeof x === 'number' && Number.isNaN(x), yn = typeof y === 'number' && Number.isNaN(y);
  if (xn) return yn ? 0 : -1;
  if (yn) return 1;
  return x < y ? -1 : x > y ? 1 : 0;
}

/** slices.Index：== で等しい最初の要素の位置（なければ -1） */
function slicesIndex(s, v) {
  return sliceElems(s).findIndex(x => valuesEqual(x, v));
}

/** reflect の種類の名前（reflect.Kind の String()） */
const KIND_NAMES = { array: 'array', map: 'map', pointer: 'ptr', struct: 'struct', func: 'func', iface: 'interface', string: 'string', bool: 'bool', chan: 'chan' };

/**
 * sort.Slice・sort.SliceStable の最初の引数（any）のスライス。本物は reflectlite.Swapper で取り出し、スライスでなければパニック。
 * nil のスライスは長さ 0 として扱う
 */
function swapperSlice(iv, ctx) {
  const empty = { array: [], offset: 0, len: 0 };
  if (iv === null) throw ctx.errorPanic('sort.Slice の最初の引数が nil です（スライスを渡します）', 'reflect: call of Swapper on zero Value');
  const u = under(iv.t);
  if (u.kind !== 'slice') {
    const kind = u.kind === 'basic' ? u.name : KIND_NAMES[u.kind] ?? u.kind;
    throw ctx.errorPanic(`sort.Slice にはスライスを渡します（${kind} は並べられません）`, `reflect: call of Swapper on ${kind} Value`);
  }
  return iv.v ?? empty;
}

/** スライスの i 番目と j 番目を入れ替える（構造体・配列の要素は中身を写す。要素を指すポインタは場所を指したまま） */
function swapElems(s, i, j) {
  const a = s.array, x = s.offset + i, y = s.offset + j;
  noteHeapWrite();
  const vx = a[x], vy = a[y];
  if (isGoArray(vx) || isGoStruct(vx)) {
    const tmp = copyValue(vx);
    assignInPlace(vx, vy);
    assignInPlace(vy, tmp);
  } else {
    a[x] = vy;
    a[y] = vx;
  }
}

/**
 * strconv の *NumError（Func・Num・Err。文面は strconv.ParseInt: parsing "12a": invalid syntax）。
 * Err は、構文と範囲の誤りなら strconv.ErrSyntax・ErrRange（errors.Is で比べられる）
 */
function numError(name, s, r, ctx) {
  const err = r.why === 'syntax' ? strconvSentinel(ctx.rt, 'strconv.ErrSyntax') : r.why === 'range' ? strconvSentinel(ctx.rt, 'strconv.ErrRange')
    : newError(r.why === 'base' ? `invalid base ${r.base}` : `invalid bit size ${r.bits}`);
  const e = makeStruct(STRCONV_NUMERROR, { Func: name.slice('strconv.'.length), Num: s, Err: err });
  return box(ptrTo(e), pointerTo(STRCONV_NUMERROR));
}

export { runeToString };

// ── time.Duration（ADR-009 の 2） ──────────────────────────────────────────────

/** time.Duration のメソッド（d はナノ秒の bigint）。String は本物の Duration.format と同じ書き方（1h2m3.5s・1.5ms・7µs） */
function durationMethod(name, d) {
  const per = { Seconds: 1000000000n, Minutes: 60000000000n, Hours: 3600000000000n };
  if (per[name]) return Number(d / per[name]) + Number(d % per[name]) / Number(per[name]);
  if (name === 'Milliseconds') return norm(d / 1000000n);
  if (name === 'Microseconds') return norm(d / 1000n);
  if (name === 'Nanoseconds') return norm(d);
  const neg = d < 0n;
  let u = neg ? -d : d;
  // 小数の部分（末尾の 0 は書かない）
  const frac = (v, prec) => {
    let digits = '';
    for (let i = 0; i < prec; i++) {
      const dg = v % 10n;
      if (digits || dg !== 0n) digits = String(dg) + digits;
      v /= 10n;
    }
    return [digits ? `.${digits}` : '', v];
  };
  let out;
  if (u < 1000000000n) {
    if (u === 0n) return '0s';
    const [prec, unit] = u < 1000n ? [0, 'ns'] : u < 1000000n ? [3, 'µs'] : [6, 'ms'];
    const [f, rest] = frac(u, prec);
    out = `${rest}${f}${unit}`;
  } else {
    const [f, rest] = frac(u, 9);
    u = rest;
    out = `${u % 60n}${f}s`;
    u /= 60n;
    if (u > 0n) {
      out = `${u % 60n}m${out}`;
      u /= 60n;
      if (u > 0n) out = `${u}h${out}`;
    }
  }
  return encodeString((neg ? '-' : '') + out);
}

/**
 * time.Time の String（本物の書式 2006-01-02 15:04:05.999999999 -0700 MST）。ゼロ値は本物と同じ 0001-01-01 00:00:00 +0000 UTC。
 * time.After の時刻は仮の時計（2009-11-10 23:00:00 UTC から。ADR-016 の 3）で、本物と同じく単調時計の読み（m=+0.500000000）も書く
 */
/** 受け手（time.Time か、それを指すポインタ p.IsZero()） */
const timeOf = (v) => (isGoPtr(v) ? ptrLoad(v) : v);

function timeString(t) {
  const ns = BigInt(t.fields.ext);
  const fmt = (date, nanos) => {
    const frac = pad2(nanos, 9).replace(/0+$/, '');
    return `${pad2(date.getUTCFullYear(), 4)}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}${frac ? `.${frac}` : ''} +0000 UTC`;
  };
  if (BigInt(t.fields.wall) === 0n && ns === 0n) return encodeString('0001-01-01 00:00:00 +0000 UTC');
  const { date, nanos } = clockParts(ns);
  return encodeString(`${fmt(date, nanos)} m=+${ns / 1000000000n}.${pad2(nanos, 9)}`);
}

// ── 出し先（io.Writer）と log（ADR-016） ───────────────────────────────────────

/** os.Stdout・os.Stderr（*os.File）。実行ごとに 1 つずつ作る */
export function osFile(rt, name) {
  rt.osFiles ??= {};
  return (rt.osFiles[name] ??= ptrTo(makeStruct(OS_FILE)));
}

/**
 * io.Writer の値 iv に書く関数を返す（Go の文字列 s を受け取る）。書けるのは os.Stdout・os.Stderr と *strings.Builder。
 * nil は書くときにパニック（本物と同じ）。ほかの io.Writer はまだ対応していない
 */
function writerSink(iv, ctx) {
  const nil = () => { throw ctx.panic('nil', '出し先（io.Writer）が nil です', 'invalid memory address or nil pointer dereference'); };
  if (iv === null) return nil;
  const t = isPointer(iv.t) ? under(iv.t).elem : null;
  if (t === STRINGS_BUILDER) return iv.v === null ? nil : (s) => { builderMethod('WriteString', [iv.v, s], ctx); };
  if (t === OS_FILE && iv.v !== null) {
    const file = ptrLoad(iv.v);
    if (file === ptrLoad(osFile(ctx.rt, 'os.Stdout'))) return (s) => ctx.rt.write(s);
    if (file === ptrLoad(osFile(ctx.rt, 'os.Stderr'))) return (s) => ctx.rt.writeErr(s);
  }
  throw unsupportedWriter(ctx.loc);
}

/** fmt.Fprint*・os.File の Write*：書いて、(書いたバイト数, nil) を返す */
function fwrite(iv, s, ctx) {
  writerSink(iv, ctx)(s);
  return tuple([s.length, null]);
}

/** 既定のロガー（log.Println などが使う。log.Default() が返す）。出し先は os.Stderr、旗は LstdFlags */
function stdLogger(rt) {
  return (rt.logStd ??= ptrTo(makeStruct(LOG_LOGGER, { prefix: '', flag: 3, out: box(osFile(rt, 'os.Stderr'), pointerTo(OS_FILE)) })));
}

const L_DATE = 1, L_TIME = 2, L_MICRO = 4, L_LONGFILE = 8, L_SHORTFILE = 16, L_MSGPREFIX = 64;

/** 仮の時計の始まり（Go Playground と同じ 2009-11-10 23:00:00 UTC）。ミリ秒（JS の Date） */
const CLOCK_EPOCH_MS = Date.UTC(2009, 10, 10, 23, 0, 0);

/** 仮の時計のいまの時刻 → { date（UTC の Date。秒まで）, nanos（秒より下のナノ秒） } */
function clockParts(ns) {
  const n = BigInt(ns);
  return { date: new Date(CLOCK_EPOCH_MS + Number(n / 1000000000n) * 1000), nanos: Number(n % 1000000000n) };
}
const pad2 = (n, w = 2) => String(n).padStart(w, '0');

/** ロガー l（ポインタ）で 1 行を書く（本物の log.go の formatHeader・output と同じ順） */
function logOutput(l, s, ctx) {
  const lg = ptrLoad(l).fields;
  const flag = Number(lg.flag);
  let head = '';
  if (!(flag & L_MSGPREFIX)) head += lg.prefix;
  if (flag & (L_DATE | L_TIME | L_MICRO)) {
    const { date, nanos } = clockParts(ctx.rt.sched?.now ?? 0);
    if (flag & L_DATE) head += `${pad2(date.getUTCFullYear(), 4)}/${pad2(date.getUTCMonth() + 1)}/${pad2(date.getUTCDate())} `;
    if (flag & (L_TIME | L_MICRO)) {
      head += `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
      if (flag & L_MICRO) head += `.${pad2(Math.floor(nanos / 1000), 6)}`;
      head += ' ';
    }
  }
  // ファイル名は main.go（エンジンにはフォルダーがないので、Llongfile も同じ）。行は呼び出した行
  if (flag & (L_SHORTFILE | L_LONGFILE)) head += `main.go:${ctx.loc?.line ?? 0}: `;
  if (flag & L_MSGPREFIX) head += lg.prefix;
  writerSink(lg.out, ctx)(head + s + (s.endsWith('\n') ? '' : '\n'));
}

/** log の関数・*log.Logger のメソッド（l はロガーを指すポインタ） */
function logCall(name, l, args, ctx) {
  if (l === null) throw ctx.panic('nil', 'nil の *log.Logger のメソッドを呼ぼうとしました', 'invalid memory address or nil pointer dereference');
  const lg = ptrLoad(l);
  switch (name) {
    case 'SetFlags': noteHeapWrite(); lg.fields.flag = args[0]; return undefined;
    case 'Flags': return lg.fields.flag;
    case 'SetPrefix': noteHeapWrite(); lg.fields.prefix = args[0]; return undefined;
    case 'Prefix': return lg.fields.prefix;
    case 'SetOutput': writerSink(args[0], ctx); noteHeapWrite(); lg.fields.out = args[0]; return undefined;
    case 'Writer': return lg.fields.out;
  }
  const m = /^(Print|Fatal|Panic)(f|ln|)$/.exec(name);
  if (!m) throw ctx.panic('other', `log.${name} はまだ対応していません`, `log.${name} is not supported yet`);
  const s = m[2] === 'f' ? sprintf(args[0], anyArgs(args[1]), ctx) : m[2] === 'ln' ? sprintln(anyArgs(args[0]), ctx) : sprint(anyArgs(args[0]), ctx);
  logOutput(l, s, ctx);
  if (m[1] === 'Fatal') throw new ExitSignal(1);   // os.Exit(1)：defer は動かない
  if (m[1] === 'Panic') throw ctx.textPanic(s);
  return undefined;
}
