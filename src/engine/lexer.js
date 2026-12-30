/**
 * lexer.js — Go の字句（構文エラーの説明と、リテラルの値を読むのに使う）
 *
 * 文の形は `@lezer/go` の木から作る（parse.js）。字句は、構文エラーの位置の前後を本物の go と同じ言葉で説明するため
 * （`unexpected name x at end of statement`・`unexpected newline, expected {`）と、数・文字列・ルーンのリテラルの値を
 * 読むために使う。行の終わりのセミコロンの自動挿入（Go の仕様の Semicolons）も行う。
 */
import { encodeString } from './values.js';

export const KEYWORDS = new Set([
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough', 'for', 'func', 'go', 'goto',
  'if', 'import', 'interface', 'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type', 'var',
]);

const OPS = [
  '<<=', '>>=', '&^=', '...', '&&', '||', '<-', '++', '--', '==', '!=', '<=', '>=', ':=', '+=', '-=', '*=', '/=', '%=',
  '&=', '|=', '^=', '<<', '>>', '&^', '+', '-', '*', '/', '%', '&', '|', '^', '<', '>', '=', '!', '(', ')', '[', ']',
  '{', '}', ',', ';', '.', ':', '~',
];

/**
 * 字句に分ける。改行の前の字句が名前・リテラル・break などなら、改行の位置に自動のセミコロン（auto: true）を入れる
 * @returns {{ t: string, v: string, from: number, to: number, auto?: boolean }[]}
 */
export function tokenize(src) {
  const out = [];
  let i = 0;
  const needSemi = () => {
    const last = out[out.length - 1];
    if (!last) return false;
    if (['name', 'int', 'float', 'imag', 'rune', 'string'].includes(last.t)) return true;
    if (last.t === 'keyword') return ['break', 'continue', 'fallthrough', 'return'].includes(last.v);
    return ['++', '--', ')', ']', '}'].includes(last.v) && last.t === 'op';
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') {
      if (needSemi()) out.push({ t: 'semi', v: '\n', from: i, to: i, auto: true });
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      const body = src.slice(i, end < 0 ? src.length : end + 2);
      if (body.includes('\n') && needSemi()) out.push({ t: 'semi', v: '\n', from: i, to: i, auto: true });
      i += body.length;
      continue;
    }
    const start = i;
    if (/[A-Za-z_\u0080-￿]/.test(c)) {
      while (i < src.length && /[\w\u0080-￿]/.test(src[i])) i++;
      const v = src.slice(start, i);
      out.push({ t: KEYWORDS.has(v) ? 'keyword' : 'name', v, from: start, to: i });
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(0[xX][0-9a-fA-F_]*(\.[0-9a-fA-F_]*)?([pP][+-]?[0-9_]+)?|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*(\.[0-9_]*)?([eE][+-]?[0-9_]+)?|\.[0-9][0-9_]*([eE][+-]?[0-9_]+)?)i?/.exec(src.slice(i));
      const v = m[0];
      i += v.length;
      const t = v.endsWith('i') ? 'imag' : /^0[xX]/.test(v) ? (/[.pP]/.test(v) ? 'float' : 'int') : /[.eE]/.test(v) ? 'float' : 'int';
      out.push({ t, v, from: start, to: i });
      continue;
    }
    if (c === '"' || c === '`' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) {
        if (c !== '`' && src[i] === '\\') i++;
        else if (c !== '`' && src[i] === '\n') break;
        i++;
      }
      i++;
      out.push({ t: c === "'" ? 'rune' : 'string', v: src.slice(start, i), from: start, to: i });
      continue;
    }
    const op = OPS.find(o => src.startsWith(o, i));
    if (op) {
      out.push({ t: op === ';' ? 'semi' : 'op', v: op, from: start, to: start + op.length });
      i += op.length;
      continue;
    }
    out.push({ t: 'bad', v: c, from: start, to: start + 1 });
    i++;
  }
  if (needSemi()) out.push({ t: 'semi', v: '\n', from: src.length, to: src.length, auto: true });
  out.push({ t: 'eof', v: '', from: src.length, to: src.length });
  return out;
}

/** 本物の go の構文エラーでの字句の書き方（name x・literal 1・keyword else・newline・EOF・記号はそのまま） */
export function describeToken(tk) {
  switch (tk.t) {
    case 'name': return `name ${tk.v}`;
    case 'keyword': return `keyword ${tk.v}`;
    case 'int': case 'float': case 'imag': case 'rune': case 'string': return `literal ${tk.v}`;
    case 'semi': return tk.auto ? 'newline' : 'semicolon';
    case 'eof': return 'EOF';
  }
  return tk.v;
}

// ── リテラルの値 ────────────────────────────────────────────────────────────────

/** 整数のリテラル → BigInt（07 は 8 進、0x・0b・0o、_ の区切り） */
export function parseIntLiteral(text) {
  const s = text.replace(/_/g, '');
  if (/^0[0-7]+$/.test(s)) return BigInt(`0o${s.slice(1)}`);
  if (/^0[oO]/.test(s)) return BigInt(`0o${s.slice(2)}`);
  return BigInt(s);
}

export function parseFloatLiteral(text) {
  const s = text.replace(/_/g, '');
  if (/^0[xX]/.test(s)) {
    const m = /^0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([+-]?\d+))?$/.exec(s);
    const frac = m[2] ?? '';
    const mant = parseInt((m[1] || '0') + frac, 16);
    return mant * 2 ** (Number(m[3] ?? 0) - 4 * frac.length);
  }
  return Number(s);
}

/**
 * 文字列・ルーンのリテラルの中身を読む。
 * @returns {{ ok: true, bytes: string } | { ok: false, error: string, at: number }}  bytes は Go の文字列（バイトの列）
 */
export function unquote(text) {
  if (text[0] === '`') return { ok: true, bytes: encodeString(text.slice(1, -1).replace(/\r/g, '')) };
  const body = text.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== '\\') {
      const cp = body.codePointAt(i);
      out += encodeString(String.fromCodePoint(cp));
      if (cp > 0xffff) i++;
      continue;
    }
    const e = body[++i];
    const simple = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, '\\': 92, "'": 39, '"': 34 };
    if (e in simple) {
      if ((e === "'" && text[0] === '"') || (e === '"' && text[0] === "'")) return { ok: false, error: 'unknown escape', at: i + 1 };
      out += String.fromCharCode(simple[e]);
    } else if (e === 'x') {
      out += String.fromCharCode(parseInt(body.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (/[0-7]/.test(e)) {
      out += String.fromCharCode(parseInt(body.slice(i, i + 3), 8) & 0xff);
      i += 2;
    } else if (e === 'u' || e === 'U') {
      const n = e === 'u' ? 4 : 8;
      out += encodeString(String.fromCodePoint(parseInt(body.slice(i + 1, i + 1 + n), 16)));
      i += n;
    } else {
      // at：\ の次の文字の位置（text の中。本物のエラーの位置と同じ）
      return { ok: false, error: 'unknown escape', at: i + 1 };
    }
  }
  return { ok: true, bytes: out };
}

/** ルーンのリテラル（'a'・'\n'・'あ'）→ コードポイント */
export function runeValue(text) {
  const body = text.slice(1, -1);
  if (body[0] !== '\\') return body.codePointAt(0);
  // ルーンの引用符のまま読む（'\'' は正しく、'\"' は誤り。文字列ではその逆）
  const r = unquote(`'${body}'`);
  if (!r.ok) return null;
  const s = r.bytes;
  if (s.length === 1) return s.charCodeAt(0);
  return new TextDecoder().decode(Uint8Array.from(s, ch => ch.charCodeAt(0))).codePointAt(0);
}
