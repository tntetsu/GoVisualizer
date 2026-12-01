/**
 * builtins.js — 標準パッケージの関数の動き（型は packages.js）
 *
 * 引数は評価器の値（values.js）。...any の引数はインターフェースの値（{ t, v }）のスライス。
 * ctx：{ write(s)・callMethod(v, t, name)・panic(kind, ja, en)・rt・loc }
 */
import { ExitSignal } from './errors.js';
import { T, ERROR_STRING, sliceOf, under } from './types.js';
import {
  sliceElems, makeSlice, makeArray, box, decodeRune, runeToString, encodeString, decodeString, ptrStore, isGoIface, norm,
} from './values.js';
import { sprint, sprintln, sprintf } from './fmt.js';
import { arrayOf } from './types.js';
import { noteHeapWrite } from './write-tracking.js';

const tuple = (values) => ({ __type__: 'GoTuple', values });

/** ...any のスライス → [[値, 型], …]（fmt に渡す形） */
const anyArgs = (s) => sliceElems(s).map(x => (isGoIface(x) ? [x.v, x.t] : [null, null]));

/** errors.New・fmt.Errorf の値（本物は *errors.errorString） */
const newError = (msg) => box({ __type__: 'GoError', msg }, ERROR_STRING);

/** []string のスライスを作る */
function stringSlice(items) {
  const arr = makeArray(arrayOf(T.string, items.length), items);
  arr.__g.backing = true;
  return makeSlice(sliceOf(T.string), arr, 0, items.length, items.length);
}

const isSpace = (c) => c === 32 || (c >= 9 && c <= 13) || c === 0x85 || c === 0xa0;

/** 文字列を Unicode の大文字・小文字に（UTF-8 のまま） */
const mapCase = (s, upper) => encodeString(upper ? decodeString(s).toUpperCase() : decodeString(s).toLowerCase());

/** fmt.Scan：空白で区切った語を 1 つ読む */
function scanWord(rt, stopAtNewline) {
  const { stdin } = rt;
  const s = stdin.text;
  while (stdin.pos < s.length && /\s/.test(s[stdin.pos])) {
    if (stopAtNewline && s[stdin.pos] === '\n') return null;
    stdin.pos++;
  }
  if (stdin.pos >= s.length) return null;
  const start = stdin.pos;
  while (stdin.pos < s.length && !/\s/.test(s[stdin.pos])) stdin.pos++;
  return s.slice(start, stdin.pos);
}

function scan(args, ctx, line) {
  const ptrs = sliceElems(args[0]);
  let n = 0;
  for (const p of ptrs) {
    const at = ctx.rt.stdin.pos;
    const word = scanWord(ctx.rt, line && n > 0);
    if (word === null) return tuple([n, newError(n === 0 ? 'EOF' : 'unexpected newline')]);
    // 読めない語は読まなかったことにする（本物は、数の始まりでない文字を読み進めない）
    const fail = (msg) => { ctx.rt.stdin.pos = at; return tuple([n, newError(msg)]); };
    const t = under(p.t).elem;
    const u = under(t);
    let v;
    if (u.cls === 'int') {
      if (!/^[+-]?\d+$/.test(word)) return fail('expected integer');
      v = norm(BigInt(word));
    } else if (u.cls === 'float') {
      v = Number(word);
      if (Number.isNaN(v)) return fail('strconv.ParseFloat: parsing ' + JSON.stringify(word) + ': invalid syntax');
    } else if (u.cls === 'string') v = encodeString(word);
    else if (u.cls === 'bool') v = word === 'true';
    ptrStore(p.v, v);
    n++;
  }
  return tuple([n, null]);
}

/**
 * パッケージの関数を呼ぶ
 * @param {string} name 'fmt.Println' など
 */
export function callPackage(name, args, ctx) {
  switch (name) {
    // ── fmt ──
    case 'fmt.Println': { const s = sprintln(anyArgs(args[0]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Print': { const s = sprint(anyArgs(args[0]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Printf': { const s = sprintf(args[0], anyArgs(args[1]), ctx); ctx.write(s); return tuple([s.length, null]); }
    case 'fmt.Sprintf': return sprintf(args[0], anyArgs(args[1]), ctx);
    case 'fmt.Sprint': return sprint(anyArgs(args[0]), ctx);
    case 'fmt.Sprintln': return sprintln(anyArgs(args[0]), ctx);
    case 'fmt.Errorf': return newError(sprintf(args[0], anyArgs(args[1]), ctx));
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
      if (args[1] < 0) throw ctx.panic('other', 'strings.Repeat の回数が負の数です', 'strings: negative Repeat count');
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

    // ── strconv ──
    case 'strconv.Itoa': return String(args[0]);
    case 'strconv.Atoi': {
      const s = args[0];
      if (/^[+-]?\d+$/.test(s)) {
        const b = BigInt(s);
        if (b > (1n << 63n) - 1n || b < -(1n << 63n)) {
          return tuple([b > 0n ? norm((1n << 63n) - 1n) : norm(-(1n << 63n)), newError(`strconv.Atoi: parsing ${JSON.stringify(decodeString(s))}: value out of range`)]);
        }
        return tuple([norm(b), null]);
      }
      return tuple([0, newError(`strconv.Atoi: parsing ${quoteGo(s)}: invalid syntax`)]);
    }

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
    case 'os.Exit': throw new ExitSignal(Number(args[0]));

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

    // ── unicode ──
    case 'unicode.IsUpper': { const c = String.fromCodePoint(Number(args[0])); return c !== c.toLowerCase() && c === c.toUpperCase(); }
    case 'unicode.IsLower': { const c = String.fromCodePoint(Number(args[0])); return c !== c.toUpperCase() && c === c.toLowerCase(); }
    case 'unicode.IsLetter': return /\p{L}/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.IsDigit': return /\p{Nd}/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.IsSpace': return /\s/u.test(String.fromCodePoint(Number(args[0])));
    case 'unicode.ToUpper': return String.fromCodePoint(Number(args[0])).toUpperCase().codePointAt(0);
    case 'unicode.ToLower': return String.fromCodePoint(Number(args[0])).toLowerCase().codePointAt(0);
  }
  throw ctx.panic('other', `${name} はまだ対応していません`, `${name} is not supported yet`);
}

/** strconv.Quote の簡単なもの（エラーの文面の "abc"） */
function quoteGo(s) {
  return JSON.stringify(decodeString(s));
}

export { runeToString };
