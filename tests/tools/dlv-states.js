/**
 * dlv-states.js — 本物の Go（go build + Delve）の、変数の状態の変化の列（ADR-004）
 *
 * `-gcflags=all=-N -l`（最適化を切る）でビルドし、Delve をヘッドレス（JSON-RPC）で動かす。main.main から `step` で
 * 1 行ずつ進め、main.go の中で止まるたびに、いまのフレームの引数とローカル変数を読み、前回から変わったものを
 * 「関数名:変数名=値」として順に記録する（state-changes.js が GoDebugger のトレースから同じ形の列を作る）。
 *
 * 比べ方で決めたこと（ADR-004）：
 * - 関数に入った最初の停止（func の行）は、まだ引数が入っていないので記録しない。関数の宣言の行は、このエンジンの構文の
 *   変換で求める（Delve の関数の情報には行がない。名前の付け方（main.func1）が本物と同じかの確認にもなる）
 * - 名前のない戻り値（~r0）は比べない。クロージャのフレームでは、取り込んだ変数を比べない（Delve では宣言の行が取れないことが
 *   あるので、検査（check.js）が記録した、クロージャが取り込んだ名前で除く）
 * - main.go の外（fmt・runtime の中）で止まったら stepOut で戻る。main.go のすべての行にブレークポイントを置くので、fmt の中から
 *   呼ばれる String()・パニックの後の defer の中でも止まる。main.main から出たら終わる
 * - 1 行で書いた関数（func (d Dog) Sound() string { return … }）は、本物の止まり方が呼び方（インターフェース経由・fmt の中から）
 *   で変わるので比べない（state-changes.js も、そのフレームを記録しない）
 * - 値の書き方は srepr（state-changes.js と同じ）：スライスは len/cap と要素、map はキーの順、ポインタは <ptr>・nil
 * - 関数の値を受ける引数（func run(f func()) { f() … }）は、関数の最初の文の行で Delve が読めない（unreadable。値はもう
 *   スタックに写してあるが、DWARF の位置がまだレジスタを指し、そこから関数の値をたどって read out of bounds になる）。
 *   これを nil と書くと、nil → <func> と 2 回変わったことになって食い違った（P2-015）。読めない変数は、その停止では
 *   列に「保留」の場所だけを取り（その停止の中の名前の順のまま）、同じフレームで次に読めた値をその場所に入れる。
 *   読めないまま関数を出たら、保留を捨てる（nil の関数を渡したときも、次の停止で nil と読めて同じ扱いになる）
 * - range の見出しが複数の行にまたがる（for _, c := range []struct {\n…\n}{{…}} {）と、Delve は最初の繰り返しの前に、
 *   見出しの途中の行（リテラルを作る行）で止まる。そこでは range の変数（c）がもう有効範囲に入っているが、まだ代入されて
 *   おらず、Delve は初期化していないメモリ（ゼロ値のことも、前に使ったごみのこともある）を読む。本物の Go のプログラムからは
 *   見えない値なので、見出しの 2 行目からの停止では、その range が宣言した変数を読まない（P2-029。エンジンは見出しの
 *   途中の行で止まらず、変数は最初の繰り返しで初めて見える）。複数の行にまたがる変数の宣言（`students := []Student{` から `}` まで）も同じで、
 *   Delve は宣言の途中の行（要素の行）で止まり、まだ代入していない変数のごみ（len が 5 兆など）を読む。宣言の 2 行目から
 *   最後の行までの停止では、その宣言の変数を読まない（HAR-013）
 * - 標準パッケージの関数（strings.(*Builder).WriteRune など）から stepOut で戻ると、Delve は同じ行の途中（戻り値を変数に
 *   入れる前）でもう一度止まる。エンジンは標準パッケージの関数をフレームにしないので、そこでは止まらない。
 *   `n, err := b.WriteRune('あ')` では、本物は b の変化を先に、n・err を次の停止で記録し、エンジンは名前の順（b・err・n）に
 *   1 つの停止で記録して食い違った。main.go を通らずに同じフレームの同じ行へ戻った停止は記録せず、変化は次の停止に回す（P2-030）
 *
 * 結果は tests/.cache/ に、このファイル・Go の版・ソース・入力のハッシュで残す。
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import net from 'node:net';
import { goVersionString } from './go-oracle.js';
import { parse } from '../../src/engine/parse.js';
import { check } from '../../src/engine/check.js';
import { nameFunctions } from '../../src/engine/interpreter.js';
import { GoType } from '../../src/engine/types.js';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const CACHE = join(ROOT, 'tests/.cache');
const SELF = new URL(import.meta.url).pathname;
const MAX_STOPS = 20_000;

// Go の reflect.Kind
const K = { Bool: 1, Int: 2, Int8: 3, Int16: 4, Int32: 5, Int64: 6, Uint: 7, Uint8: 8, Uint16: 9, Uint32: 10, Uint64: 11, Uintptr: 12,
  Float32: 13, Float64: 14, Array: 17, Chan: 18, Func: 19, Interface: 20, Map: 21, Ptr: 22, Slice: 23, String: 24, Struct: 25 };

/** Delve の変数 → 比べる書き方（state-changes.js の srepr と同じ形） */
export function dlvRepr(v, depth = 0) {
  if (!v || v.kind === 0) return 'nil';
  if (depth >= 3) return '…';
  const k = v.kind;
  // 名前を付けた整数の型の値は、定数の名前付きで書かれる（Sunday (0)）。数だけを比べる
  if (k >= K.Int && k <= K.Uintptr) return /\((-?\d+)\)$/.exec(v.value)?.[1] ?? v.value;
  if (k === K.Float32) return floatRepr(Math.fround(Number(fixFloat(v.value))));
  if (k === K.Float64) return floatRepr(Number(fixFloat(v.value)));
  if (k === K.Bool) return v.value;
  if (k === K.String) return JSON.stringify(v.value);
  if (k === K.Ptr) return v.value === '0' ? 'nil' : '<ptr>';
  if (k === K.Func) return !v.value || v.value === 'nil' ? 'nil' : '<func>';
  if (k === K.Slice) {
    if (!v.base) return 'nil';
    return `${v.len}/${v.cap}[${(v.children ?? []).map(c => dlvRepr(c, depth + 1)).join(', ')}]`;
  }
  if (k === K.Array) return `[${(v.children ?? []).map(c => dlvRepr(c, depth + 1)).join(', ')}]`;
  // ランタイムの添字の範囲の外のエラー：添字と長さだけを比べる（signed・code は本物の作り方による）
  if (k === K.Struct && v.type === 'runtime.boundsError') return `{x=${v.children?.[0]?.value}, y=${v.children?.[1]?.value}, …}`;
  if (k === K.Struct) return `{${(v.children ?? []).map(c => `${c.name}=${dlvRepr(c, depth + 1)}`).join(', ')}}`;
  if (k === K.Map) {
    if (!v.base) return 'nil';
    const ch = v.children ?? [];
    const items = [];
    for (let i = 0; i + 1 < ch.length; i += 2) items.push(`${dlvRepr(ch[i], depth + 1)}: ${dlvRepr(ch[i + 1], depth + 1)}`);
    return `map{${items.sort().join(', ')}}`;
  }
  // チャネル：Delve は runtime.hchan のフィールドを子に持つ（nil は子がない）。入っている数と容量だけを比べる（P7-001）
  if (k === K.Chan) {
    const ch = v.children ?? [];
    if (!ch.length) return 'nil';
    const f = (name) => ch.find(c => c.name === name)?.value;
    return `chan ${f('qcount')}/${f('dataqsiz')}`;
  }
  if (k === K.Interface) {
    const c = v.children?.[0];
    if (!c || c.kind === 0) return 'nil';
    return dlvRepr(c, depth);
  }
  return `?${k}`;
}

/** Delve の小数の書き方（+Inf・NaN）を JS の数に */
const fixFloat = (s) => (s === '+Inf' ? 'Infinity' : s === '-Inf' ? '-Infinity' : s);

/** 小数の書き方（JS のいちばん短い書き方。両側で同じ） */
export function floatRepr(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '+Inf' : '-Inf';
  return Object.is(x, -0) ? '-0' : String(x);
}

/** Delve の関数の名前 → GoDebugger のフレームの名前（main.main → main、main.(*P).M → (*P).M、main.main.func1 → main.func1） */
/** Delve の関数の名前 → エンジンの名前。総称関数の型引数（Delve は形の名前 Max[go.shape.int]、エンジンは Max[int]）は、両方で外して比べる（ADR-007） */
export const frameName = (fn) => withoutTypeArgs(fn.replace(/^main\./, ''));
export const withoutTypeArgs = (name) => { let s = name; for (let t = ''; t !== s;) { t = s; s = s.replace(/\[[^[\]]*\]/g, ''); } return s; };

/** Delve を JSON-RPC で動かす */
async function withDelve(dir, fn) {
  const p = spawn('dlv', ['exec', './prog', '--headless', '--api-version=2', '--listen=127.0.0.1:0', '-r', 'stdin:in.txt', '-r', 'stdout:out.txt'], { cwd: dir });
  try {
    let buf = '';
    const port = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('dlv: 起動しない')), 20_000);
      p.stdout.on('data', d => { buf += d; const m = /listening at: [\d.]+:(\d+)/.exec(buf); if (m) { clearTimeout(timer); res(Number(m[1])); } });
      p.on('exit', () => rej(new Error(`dlv: 終了した ${buf}`)));
    });
    const sock = net.connect(port, '127.0.0.1');
    await new Promise((res, rej) => { sock.on('connect', res); sock.on('error', rej); });
    let id = 0, rbuf = '';
    const pending = new Map();
    sock.on('data', d => {
      rbuf += d;
      let i;
      while ((i = rbuf.indexOf('\n')) >= 0) {
        const line = rbuf.slice(0, i);
        rbuf = rbuf.slice(i + 1);
        const m = JSON.parse(line);
        pending.get(m.id)?.(m);
        pending.delete(m.id);
      }
    });
    const call = (method, params) => new Promise((res) => {
      const k = id++;
      pending.set(k, res);
      sock.write(`${JSON.stringify({ method: `RPCServer.${method}`, params: [params], id: k })}\n`);
    });
    try { return await fn(call); } finally { sock.destroy(); }
  } finally {
    p.kill('SIGKILL');
  }
}

/** 構文の変換から、関数の宣言の行と、Delve が途中で止まる複数の行の見出し・宣言（その間は変数を読まない）を求める */
export function sourceInfo(source) {
  const ast = check(parse(source));
  nameFunctions(ast);
  const funcLines = new Map();
  const rangeHeads = [];   // 複数の行にまたがる range の見出しと変数の宣言（上のコメント）
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n) || n instanceof GoType) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') && n.displayName) {
      funcLines.set(n.displayName, { line: n.loc.line, captures: n.captures ?? new Set(), oneLine: n.body.body.length > 0 && n.body.body[0].loc.line === n.loc.line });
    }
    if (n.type === 'ForOfStatement' && n.define && n.body.loc.line > n.loc.line) {
      rangeHeads.push({ from: n.loc.line, to: n.body.loc.line, names: new Set([n.key, n.value].filter(Boolean).map(v => v.name)) });
    }
    // 複数の行にまたがる変数の宣言（students := []Student{\n…\n}）：途中の行では、その変数はまだ代入されていない（P5 の後。CI で見つけた）
    if (n.type === 'VariableDeclaration' && n.range) {
      const to = source.slice(0, n.range[1]).split('\n').length;
      if (to > n.loc.line) rangeHeads.push({ from: n.loc.line, to, names: new Set(n.declarations.map(d => d.id?.name ?? d.name).filter(Boolean)) });
    }
    for (const k of Object.keys(n)) if (!['loc', 'end', 'range', 'ref', 'gtype', 'sig', 'method', 'litType', 'recvType', 'resultVars'].includes(k)) walk(n[k]);
  };
  walk(ast.body);
  return { funcLines, rangeHeads };
}

/** @returns {Promise<{ changes: string[], error: string|null }>} */
export async function dlvChanges(source, stdin = '') {
  const key = createHash('sha256').update(readFileSync(SELF)).update('\0').update(goVersionString()).update('\0').update(source).update('\0').update(stdin).digest('hex').slice(0, 24);
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `dlv-${key}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const dir = mkdtempSync(join(tmpdir(), 'gov-dlv-'));
  try {
    writeFileSync(join(dir, 'main.go'), source);
    writeFileSync(join(dir, 'in.txt'), stdin);
    const b = spawnSync('go', ['build', '-gcflags=all=-N -l', '-o', 'prog', 'main.go'], { cwd: dir, encoding: 'utf8', env: { ...process.env, GOTOOLCHAIN: 'local' } });
    if (b.status !== 0) return { changes: [], error: `go build: ${b.stderr}` };
    const { funcLines, rangeHeads } = sourceInfo(source);
    const r = await withDelve(dir, (call) => trace(call, funcLines, rangeHeads, source.split('\n').length));
    writeFileSync(cacheFile, JSON.stringify(r));
    return r;
  } catch (e) {
    return { changes: [], error: String(e?.message ?? e) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const CFG = { FollowPointers: true, MaxVariableRecurse: 3, MaxStringLen: 1000, MaxArrayValues: 200, MaxStructFields: -1 };

async function trace(call, funcLines, rangeHeads, maxLine) {
  const changes = [];
  const prev = new Map();   // フレーム（深さと関数の名前）→ 最後に記録した値
  const pending = new Map();   // フレーム → 読めなかった変数の名前 → 列の中の保留の場所（上のコメント）
  const done = (error) => ({ changes: changes.filter(c => c !== null), error });
  await call('CreateBreakpoint', { Breakpoint: { FunctionName: 'main.main' } });
  let st = (await call('Command', { name: 'continue' })).result?.State;
  const file = st?.currentThread?.file;
  for (let line = 1; line <= maxLine; line++) await call('CreateBreakpoint', { Breakpoint: { File: file, Line: line, Name: `L${line}` } });
  let stops = 0;
  let last = null;
  const panicking = new Set();   // パニックが起きたフレーム（その後は比べない。state-changes.js も同じ）
  let outside = false;           // 前の main.go の停止から、main.go の外を通ってきたか
  while (st && !st.exited && stops++ < MAX_STOPS) {
    const th = st.currentThread;
    if (!th) break;
    const fn = th.function?.name ?? '';
    if (th.breakpoint?.name === 'unrecovered-panic' || th.breakpoint?.name === 'runtime-fatal-throw') break;
    if (!th.file.endsWith('/main.go') || !fn.startsWith('main.')) {
      if (fn === 'runtime.main' || fn.startsWith('runtime.goexit')) break;   // main.main から出た
      outside = true;
      if (fn === 'runtime.gopanic') {
        // panic(v) を呼んだフレーム：その後（recover の後の閉じかっこ）の値は、コンパイラの都合で古いことがあるので比べない
        const stack = (await call('Stacktrace', { Id: -1, Depth: 100, Full: false })).result?.Locations ?? [];
        const j = stack.findIndex(l => l.function?.name?.startsWith('main.'));
        if (j >= 0) panicking.add(`${stack.length - j}:${frameName(stack[j].function.name)}`);
      }
      const r = await call('Command', { name: 'stepOut' });
      if (r.error) break;
      st = r.result.State;
      continue;
    }
    const name = frameName(fn);
    if (!funcLines.has(name)) return done(`関数 ${name} の宣言の行が分からない（名前の付け方が本物と違う）`);
    const stack = (await call('Stacktrace', { Id: -1, Depth: 100, Full: false })).result?.Locations ?? [];
    const key = `${stack.length}:${name}`;
    // 関数に入った：前の停止よりスタックが深いか、main.go の外（fmt の中など）から関数の行に来た（fmt が String() を続けて
    // 呼ぶときは、呼び出し元の main.go で止まらない）
    const info = funcLines.get(name);
    const entering = !last || stack.length > last.depth || (outside && th.line === info.line);
    // 標準パッケージの関数から、main.go を通らずに同じフレームの同じ行へ戻った（下のコメントの P2-030）
    const midLine = outside && !entering && last?.key === key && last.line === th.line;
    outside = false;
    if (entering) {
      prev.delete(key);
      pending.delete(key);
      panicking.delete(key);
    }
    if (entering && th.line === info.line) {
      // 関数に入った最初の停止（func の行）：まだ引数が入っていない
    } else if (panicking.has(key) || info.oneLine || midLine) {
      // パニックの後のフレーム・1 行で書いた関数・標準パッケージの関数から戻った行の途中
    } else {
      const args = (await call('ListFunctionArgs', { Scope: { GoroutineID: -1, Frame: 0 }, Cfg: CFG })).result?.Args ?? [];
      const locals = (await call('ListLocalVars', { Scope: { GoroutineID: -1, Frame: 0 }, Cfg: CFG })).result?.Variables ?? [];
      const fstart = info.line;
      const closure = /\.func\d+(\.\d+)*$/.test(fn);
      const vars = {};
      const unreadable = new Set();
      // range の見出しの途中の行：その range の変数はまだ代入されていない（上のコメント）
      const heads = rangeHeads.filter(h => th.line > h.from && th.line <= h.to);
      for (const v of [...args, ...locals]) {
        if (v.name.startsWith('~') || v.name === '_' || v.name.startsWith('&')) continue;
        if (closure && ((v.DeclLine && v.DeclLine < fstart) || info.captures.has(v.name))) continue;   // 取り込んだ変数（検査が記録した名前）
        if (v.flags & 4) continue;   // VariableShadowed（内側の同じ名前の変数に隠れた外側の変数）
        if (heads.some(h => v.DeclLine === h.from && h.names.has(v.name))) continue;
        if (v.unreadable) unreadable.add(v.name);   // 関数の最初の文の行の、関数の値の引数（上のコメント）
        vars[v.name] = dlvRepr(v);
      }
      const old = prev.get(key) ?? {};
      const cur = { ...old };
      for (const k of Object.keys(vars).sort()) {
        const p = pending.get(key)?.get(k);
        if (unreadable.has(k)) {
          // 前に記録した値があれば変わっていないとみなす。まだ値がなければ、場所だけを取る
          if (!(k in old) && !p) {
            if (!pending.has(key)) pending.set(key, new Map());
            pending.get(key).set(k, changes.push(null) - 1);
          }
          continue;
        }
        if (p !== undefined) {
          changes[p] = `${name}:${k}=${vars[k]}`;
          pending.get(key).delete(k);
        } else if (old[k] !== vars[k]) changes.push(`${name}:${k}=${vars[k]}`);
        cur[k] = vars[k];
      }
      prev.set(key, cur);
    }
    last = { key, line: th.line, depth: stack.length };
    if (process.env.DLV_DEBUG) console.error('stop', name, th.line, key);
    const r = await call('Command', { name: 'step' });
    if (r.error) return done(`dlv: ${r.error}`);
    st = r.result.State;
  }
  if (stops >= MAX_STOPS) return done('dlv: 止まる回数が多すぎる');
  return done(null);
}
