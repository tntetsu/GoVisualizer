/**
 * library.test.js — インタープリター単体の配布物（go-interpreter）を、そのものを import して確かめる（ADR-012）
 *
 * 画面を通さず、scripts/build-lib.mjs で作った配布物（共通コアと @lezer/go を中に含めた 1 つの ES モジュール）を、
 * Node とブラウザ（Playwright の Chromium）の両方で import して動かす。CppVisualizer の tests/library.test.js の写し。
 * - 約束した export の名前の一覧（黙って変えない。変えたら版を上げる）
 * - 配布物とソースで、題材の結果が同じ（まとめ方で壊れていない）
 * - 結果の形（status・output・error・exitCode・stderr・races）・既定の言語は英語・ステップ実行・ゴルーチンの流れ・値の JSON の形・repr・typeName・traceToJSON
 * - 全部の題材・テストのプログラムのトレースと panic の値に、表にない値（unknown）とエンジンの内部が出ない
 * - 配布物を読み込んでも、利用者のページのグローバル（BigInt.prototype）を変えない
 * - CLI（go-interpreter-cli.mjs）
 * - ブラウザで import して Node と同じ結果になる。利用例（lib/example.html）が表を出す
 * - 使い方の説明（docs/library.md・library.en.md）：export がすべて載っている、Known Limitations の例が本当に扱えない、変更の記録に今の版がある、
 *   標準パッケージの数え上げが今のエンジンと同じ
 * ブラウザのポートは 8176（ふさがっていれば次。ほかの画面のテストと並んで動く）。
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildLib, changelogHas, coreTag, libNames, releaseTag } from '../scripts/build-lib.mjs';
import { sortVersions } from '../scripts/lib-releases.mjs';
import { programs, traceHash } from '../scripts/compare-lib-release.mjs';
import { unreleasedNote } from '../scripts/lib/unreleased.mjs';
import * as source from '../src/lib/go-interpreter.js';
import { GoDebugger } from '../src/engine/go-debugger.js';
import { VERSION } from '../src/lib/version.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

/** 約束した export（docs/library.md の API の表と同じ） */
const API = ['BUILD', 'VERSION', 'createDebugger', 'repr', 'run', 'toJSON', 'traceToJSON', 'typeName'];

/** main の中身から Go のプログラムを作る（imports は import するパッケージ、top は main の前に置く宣言） */
const P = (body, imports = [], top = '') => `package main\n\n${imports.length ? `import (\n${imports.map(i => `\t"${i}"\n`).join('')})\n\n` : ''}${top}func main() {\n${body}\n}\n`;

let dir;
let built;
let dist;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'goi-lib-'));
  built = await buildLib({ outDir: dir });
  dist = await import(pathToFileURL(built.lib).href);
});
after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

// ── 配布物の形 ──

test('ADR-012 決定 1：配布物の export は、約束した名前だけ（ソースの入口も同じ）', () => {
  for (const m of [dist, source]) assert.deepEqual(Object.keys(m).sort(), API);
});

test('ADR-012 決定 1：配布物の名前・Release のタグ。BUILD に版・共通コアのタグ（CI と同じ）', () => {
  assert.deepEqual(libNames(), { lib: 'go-interpreter.js', cli: 'go-interpreter-cli.mjs' });
  assert.deepEqual(libNames('0.1.0'), { lib: 'go-interpreter-0.1.0.js', cli: 'go-interpreter-cli-0.1.0.mjs' });
  assert.equal(releaseTag('0.1.0'), 'go-interpreter-v0.1.0');
  assert.equal(dist.VERSION, VERSION);
  assert.equal(dist.BUILD.version, VERSION);
  assert.equal(dist.BUILD.core, coreTag());
  assert.match(dist.BUILD.coreCommit, /^[0-9a-f]{40}$/);
  assert.equal(dist.BUILD.source, false);
  assert.equal(source.BUILD.source, true);
  assert.equal(source.BUILD.version, VERSION);
});

test('ADR-012 決定 1・8：配布物は 1 つのファイルで、外のモジュールを import しない。画面の部品を含まない。先頭にライセンスの表示', () => {
  const text = readFileSync(built.lib, 'utf8');
  assert.doesNotMatch(text, /^\s*import\s.*from\s+['"]/m);
  assert.doesNotMatch(text, /\bimport\(\s*['"]/);
  assert.doesNotMatch(text, /codemirror|js-visualizer|BigInt\.prototype/i, '画面の部品（言語プロファイル）が入っている');
  const head = text.slice(0, 2000);
  for (const name of ['@lezer/go', '@lezer/lr', '@lezer/common', 'js-interpreter']) assert.ok(head.includes(name), name);
  assert.match(head, new RegExp(`go-interpreter ${VERSION.replace(/\./g, '\\.')} — a Go interpreter`));
  assert.match(head, /MIT License\. Copyright \(c\) 2026 Tetsuo Tanaka/);
  assert.match(head, /may change in 0\.x/);
  // Go の標準ライブラリから写した部分（gosort.js・goheap.js・golist.js・gorand.js）のライセンス（ADR-014 の 5・ADR-015）
  assert.match(head, /Go standard library \(sort, container\/heap, container\/list, math\/rand, math\/rand\/v2\)/);
  assert.match(head, /\(BSD-3-Clause\) Copyright 2009 The Go Authors/);
});

test('ADR-012 決定 8：配布物を読み込んでも、BigInt.prototype（利用者のページのグローバル）を変えない', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    `await import(${JSON.stringify(pathToFileURL(built.lib).href)}); await import(${JSON.stringify(pathToFileURL(join(ROOT, 'src/lib/go-interpreter.js')).href)});`
    + "console.log(Object.hasOwn(BigInt.prototype, 'toJSON'))"], { encoding: 'utf8' });
  assert.equal(r.stdout.trim(), 'false', r.stderr);
});

test('ADR-012：配布物とソースで、全部の題材とテストのプログラムの結果（状態・出力・エラー・終了コード・競合・イベントの数・トレース）が同じ', () => {
  for (const p of programs()) {
    const sum = (lib) => {
      const r = lib.run(p.src, { stdin: p.stdin, maxSteps: 2_000_000 });
      return { status: r.status, output: r.output, stderr: r.stderr, error: r.error, exitCode: r.exitCode, races: r.races, events: r.trace.length, trace: traceHash(lib, r.trace) };
    };
    assert.deepEqual(sum(dist), sum(source), p.name);
  }
});

// 振る舞いのテストは、配布物とソースの両方で流す（配布物が壊れていないこと。カバレッジは src/lib/ のソースで測る）
for (const [where, L] of [['配布物', () => dist], ['ソース', () => source]]) {
  // ── run の結果 ──

  test(`ADR-012 決定 3（${where}）：run はプログラムの誤りで投げず、状態と、型・文面・位置のそろったエラーを返す。既定の言語は英語`, () => {
    const cases = [
      // runtime.Error を満たす panic：RuntimeError:<種類>。英語は本物の panic の文面
      [P('\ta := []int{1, 2, 3}\n\ti := 5\n\tfmt.Println("x")\n\tfmt.Println(a[i])', ['fmt']), 'runtime-error', ['x'],
        { type: 'RuntimeError:index', message: 'runtime error: index out of range [5] with length 3', line: 11, column: 14 },
        '添字 5 は範囲の外です（長さは 3 なので、使える添字は 0〜2 です）'],
      [P('\tvar m map[string]int\n\tm["a"] = 1'), 'runtime-error', [], { type: 'RuntimeError:nil-map', message: 'assignment to entry in nil map', line: 5, column: 2 }, null],
      [P('\tvar x any = 1\n\ts := x.(string)\n\t_ = s'), 'runtime-error', [], { type: 'RuntimeError:conversion', message: 'interface conversion: interface {} is int, not string' }, null],
      [P('\tn := 0\n\tprintln(1 / n)'), 'runtime-error', [], { type: 'RuntimeError:div-zero', message: 'runtime error: integer divide by zero' }, null],
      [P('\tvar p *int\n\t*p = 1'), 'runtime-error', [], { type: 'RuntimeError:nil', message: 'runtime error: invalid memory address or nil pointer dereference' }, null],
      [P('\tc := make(chan int)\n\tclose(c)\n\tclose(c)'), 'runtime-error', [], { type: 'RuntimeError:chan', message: 'close of closed channel' }, null],
      [P('\ts := []int{1}\n\tn := 5\n\t_ = s[1:n]'), 'runtime-error', [], { type: 'RuntimeError:slice', message: 'runtime error: slice bounds out of range [:5] with capacity 1' }, null],
      // 利用者の panic は Panic（値は error.value）。止まり方そのものの誤りは Deadlock・FatalError
      [P('\tpanic(fmt.Sprintf("bad %d", 3))', ['fmt']), 'runtime-error', [], { type: 'Panic', message: 'bad 3', line: 8, column: 2 }, 'panic が呼ばれました：bad 3'],
      [P('\tc := make(chan int)\n\t<-c'), 'runtime-error', [], { type: 'Deadlock', message: 'fatal error: all goroutines are asleep - deadlock!' }, null],
      [P('\tvar mu sync.Mutex\n\tfmt.Println(1)\n\tmu.Unlock()', ['fmt', 'sync']), 'runtime-error', ['1'],
        { type: 'FatalError', message: 'fatal error: sync: unlock of unlocked mutex', line: 11, column: 2 }, 'ロックしていない Mutex を Unlock しました'],
      // 実行中に見つけた「まだ対応していません」は Unsupported（学習者の誤りと分ける）
      [P('\tvar r R\n\ts := bufio.NewScanner(r)\n\tfmt.Println(s.Scan())', ['bufio', 'fmt'], 'type R struct{}\n\nfunc (R) Read(p []byte) (int, error) { return 0, nil }\n\n'), 'runtime-error', [],
        { type: 'Unsupported', message: 'custom io.Reader not supported yet', line: 14, column: 7 }, null],
      // 構文エラー・コンパイルエラー・まだ対応していない構文は syntax-error。type で分ける。英語は go build の文面
      [P('\tx := 1\n\tif x > 0\n\t{\n\t}'), 'syntax-error', [], { type: 'SyntaxError', message: 'syntax error: unexpected newline, expected { after if clause', line: 5, column: 10 },
        'if の { は、if と同じ行に書きます（Go では、行の終わりに ; が自動で入ります）'],
      [P('\tx := 1'), 'syntax-error', [], { type: 'CompileError', message: 'declared and not used: x', line: 4, column: 2 }, '変数 x を宣言しましたが、使っていません（Go では、使わない変数はエラーです）'],
      [P('\tfmt.Println(regexp.MustCompile("a"))', ['fmt', 'regexp']), 'syntax-error', [], { type: 'Unsupported', message: 'package "regexp" not supported yet', line: 5, column: 2 }, null],
      [P('\tfmt.Println(1)', ['fmt']), 'ok', ['1'], null, null],
    ];
    for (const [src, status, output, error, ja] of cases) {
      const r = L().run(src);
      assert.equal(r.status, status, src);
      assert.deepEqual(r.output, output, src);
      if (error === null) assert.equal(r.error, null, src);
      else for (const [k, v] of Object.entries(error)) assert.deepEqual(r.error[k], v, `${src}: ${k}`);
      if (error) assert.deepEqual(Object.keys(r.error), error.type === 'Panic' ? ['type', 'message', 'line', 'column', 'value'] : ['type', 'message', 'line', 'column']);
      assert.equal(r.source, src);
      if (status === 'syntax-error') assert.deepEqual(r.trace, [], src);
      if (status === 'runtime-error') assert.ok(r.trace.length > 0, src);
      if (status !== 'ok') assert.equal(r.exitCode, null, src);
      if (ja !== null) assert.equal(L().run(src, { lang: 'ja' }).error.message, ja, src);
    }
  });

  test(`ADR-012 決定 3・4（${where}）：panic の値は error.value（toJSON の形）。error の panic は文面、構造体は本物と同じ (main.E) の書き方`, () => {
    const s = L().run(P('\tpanic(errors.New("boom"))', ['errors']));
    assert.equal(s.error.message, 'boom');
    assert.deepEqual(s.error.value, { type: 'interface', dynamicType: '*errors.errorString', value: { type: 'error', message: 'boom' } });
    const e = L().run(P('\tpanic(E{3})', [], 'type E struct{ c int }\n\n'));
    assert.equal(e.error.type, 'Panic');
    assert.match(e.error.message, /^\(main\.E\) 0xc/);
    assert.deepEqual(e.error.value, { type: 'interface', dynamicType: 'E', value: { type: 'struct', class: 'E', id: 1, attrs: { c: 3 } } });
  });

  test(`ADR-012 決定 3・7（${where}）：os.Exit は exitCode（誤りではない）。print・println は stderr。データ競合のおそれは races`, () => {
    const r = L().run(P('\tfmt.Println(1)\n\tprintln("dbg", 2)\n\tos.Exit(3)', ['fmt', 'os']));
    assert.equal(r.status, 'ok');
    assert.equal(r.exitCode, 3);
    assert.deepEqual(r.output, ['1']);
    assert.deepEqual(r.stderr, ['dbg 2']);
    assert.equal(L().run(P('\tfmt.Println(1)', ['fmt'])).exitCode, 0);
    const race = L().run(P('\tx := 0\n\tdone := make(chan bool)\n\tgo func() {\n\t\tx = 1\n\t\tdone <- true\n\t}()\n\tx = 2\n\t<-done\n\tfmt.Println(x)', ['fmt']));
    assert.equal(race.status, 'ok');
    assert.equal(race.races.length, 1);
    const [w] = race.races;
    assert.deepEqual({ ...w, atIndex: undefined }, { variable: 'x', write: true, loc: { line: 11, column: 3 }, flow: 2, prev: { write: true, loc: { line: 14, column: 2 }, flow: 1 }, atIndex: undefined });
    assert.ok(Number.isInteger(w.atIndex) && w.atIndex < race.trace.length);
    assert.deepEqual(race.trace[w.atIndex].races?.length > 0, true, 'atIndex は競合を見つけたイベント');
  });

  test(`ADR-012 決定 3（${where}）：上限で止まったら step-limit（type は null）。止まるまでのトレースと出力を返す。深すぎる呼び出しも止まる`, () => {
    const src = P('\tfor i := 0; ; i++ {\n\t\tfmt.Println(i)\n\t}', ['fmt']);
    const r = L().run(src, { maxSteps: 500 });
    assert.equal(r.status, 'step-limit');
    assert.ok(r.trace.length >= 490 && r.trace.length <= 520, String(r.trace.length));
    assert.ok(r.output.length > 5);
    assert.deepEqual(r.error, { type: null, message: 'Execution stopped: exceeded the maximum of 500 steps', line: null, column: null });
    assert.match(L().run(src, { maxSteps: 500, lang: 'ja' }).error.message, /最大ステップ数 500 を超えた/);
    const deep = L().run(P('\tf(0)', [], 'func f(n int) int { return f(n+1) + 1 }\n\n'));
    assert.equal(deep.status, 'runtime-error');
    assert.equal(deep.error.type, 'StackOverflow');
  });

  test(`ADR-012 決定 7（${where}）：fmt.Scan・bufio.Scanner は stdin を読む（入力は出力に入らない）。出力は行の配列。consoleLogs に出力`, () => {
    const r = L().run(P('\tvar a, b int\n\tfmt.Scan(&a, &b)\n\tfmt.Print(a + b)\n\tfmt.Println("!")\n\tfmt.Print("end")', ['fmt']), { stdin: '3 4\n' });
    assert.deepEqual(r.output, ['7!', 'end'], '最後の行が改行で終わっていなくても 1 行');
    assert.equal(r.trace[r.consoleLogs.find(l => l.level === 'log').atIndex].nodeType, 'CallExpression');
    const sc = L().run(P('\ts := bufio.NewScanner(os.Stdin)\n\tfor s.Scan() {\n\t\tfmt.Println(len(s.Text()))\n\t}', ['bufio', 'fmt', 'os']), { stdin: 'ab\ncde' });
    assert.deepEqual(sc.output, ['2', '3']);
  });

  test(`ADR-012（${where}）：使い方の誤り（source が文字列でない・lang が違う・run の結果でないもの）だけは投げる`, () => {
    assert.throws(() => L().run(42), TypeError);
    assert.throws(() => L().run(P(''), { lang: 'fr' }), TypeError);
    assert.throws(() => L().createDebugger({}), TypeError);
  });

  // ── ステップ実行 ──

  test(`ADR-012（${where}）：createDebugger の humanStep は、画面と同じ所で止まる（for の各回で止まる）`, () => {
    const dbg = L().createDebugger(L().run(SUM_LOOP));
    const lines = [];
    const is = [];
    for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) {
      lines.push(dbg.getCurrentEvent().loc.line);
      const v = dbg.getVariables('all');
      if ('i' in v) is.push(v.i);
    }
    assert.deepEqual(lines, HUMAN_LINES);
    // 画面のデバッガー（GoDebugger）と同じ所
    const screen = new GoDebugger(SUM_LOOP);
    const at = [];
    for (screen.humanStep(); !screen.isDone(); screen.humanStep()) at.push(screen.getCurrentEvent().loc.line);
    assert.deepEqual(at, HUMAN_LINES);
    assert.deepEqual([...new Set(is)], [0, 1, 2, 3]);
    dbg.humanStepBack();
    assert.equal(dbg.getCurrentEvent().loc.line, HUMAN_LINES.at(-1));
  });

  test(`ADR-012（${where}）：エラーで止まったトレースでもステップ実行できる（出力・コールスタック・戻る）`, () => {
    const r = L().run(P('\tf(2)\n\tf(0)', ['fmt'], 'func f(n int) int {\n\tfmt.Println(n)\n\treturn 10 / n\n}\n\n'));
    assert.equal(r.status, 'runtime-error');
    const dbg = L().createDebugger(r);
    assert.equal(dbg.trace, r.trace);
    dbg.continue([{ line: 9 }]);
    assert.equal(dbg.getCurrentEvent().loc.line, 9);
    assert.deepEqual(dbg.getCallStack().map(f => f.name), ['main', 'f']);
    assert.deepEqual(dbg.getConsoleOutput().map(l => l.text), ['2']);
    while (!dbg.isDone()) dbg.stepIn();
    assert.equal(dbg.cursor, r.trace.length);
    dbg.stepBack();
    assert.equal(dbg.cursor, r.trace.length - 1);
    for (const m of ['stepIn', 'stepOver', 'stepOut', 'stepBack', 'humanStep', 'humanStepBack', 'continue', 'getCurrentEvent', 'getVariables', 'getCallStack', 'getConsoleOutput', 'isDone']) {
      assert.equal(typeof dbg[m], 'function', m);
    }
  });

  test(`ADR-012 決定 2（${where}）：ゴルーチンの流れ。イベントに flow・flows、チャネルの受け渡しに comm。コールスタックは今のイベントのゴルーチンのもの`, () => {
    const r = L().run(P('\tc := make(chan int)\n\tgo func() {\n\t\tc <- 1\n\t}()\n\tfmt.Println(<-c)', ['fmt']));
    assert.equal(r.status, 'ok');
    const inG = r.trace.find(ev => ev.flow === 2);
    assert.ok(inG, 'ゴルーチンのイベントがない');
    assert.deepEqual(inG.flows.map(f => f.id), [1, 2]);
    const dbg = L().createDebugger(r);
    dbg.cursor = r.trace.indexOf(inG);
    assert.deepEqual(dbg.getCallStack().map(f => f.name), ['main.func1']);
    const t = L().traceToJSON(r.trace);
    const comm = t.filter(ev => ev.comm);
    assert.ok(comm.length >= 1, 'comm がない');
    for (const ev of comm) assert.deepEqual(Object.keys(ev.comm).sort(), ['flow', 'step']);
    const f = t.find(ev => ev.flow === 2).flows.find(x => x.id === 2);
    assert.deepEqual(Object.keys(f).filter(k => !['id', 'name', 'kind', 'state', 'wait', 'createdAt', 'loc', 'callStack'].includes(k)), []);
    assert.equal(f.name, 'main.func1');
    // 流れが 1 つのプログラムは flow を書かない
    assert.ok(L().traceToJSON(L().run(P('\tprintln(1)')).trace).every(ev => !('flow' in ev) && !('flows' in ev)));
    // flows: false で flows を省く（flow は残す）
    const noFlows = L().traceToJSON(r.trace, { flows: false });
    assert.ok(noFlows.every(ev => !('flows' in ev)));
    assert.ok(noFlows.some(ev => ev.flow === 2));
  });

  // ── 値 ──

  /** main の最後のイベントの、main の変数（と run の結果） */
  const localsOf = (src) => {
    const r = L().run(src);
    assert.equal(r.status, 'ok', JSON.stringify(r.error));
    const ev = r.trace.findLast(e => e.callStack.length === 1 && e.env?.[0] && 'done' in e.env[0]);
    return { r, ev, v: ev.env[0] };
  };

  test(`ADR-012 決定 5（${where}）：toJSON は、決まった JSON の形にする（docs/library.md の表）`, () => {
    const { v } = localsOf(VALUES);
    const j = (k) => L().toJSON(v[k]);
    assert.equal(j('n'), 3);
    assert.deepEqual(j('big'), { type: 'int', value: '18446744073709551615' });
    assert.equal(j('d'), 0.5);
    assert.deepEqual(j('inf'), { type: 'float', value: '+Inf' });
    assert.deepEqual(j('nan'), { type: 'float', value: 'NaN' });
    assert.equal(j('s'), 'hé', 'UTF-8 として正しい文字列は JS の文字列');
    assert.deepEqual(j('bad'), { type: 'string', bytes: [255] }, 'UTF-8 として正しくない文字列はバイトの列');
    assert.equal(j('b'), true);
    assert.equal(j('r'), 97, 'rune は数');
    assert.deepEqual(j('arr'), { type: 'array', class: '[3]int', id: j('arr').id, items: [1, 2, 3] });
    assert.deepEqual(j('sl'), { type: 'slice', class: '[]int', len: 1, cap: 2, offset: 1, array: j('arr') });
    assert.deepEqual(j('m'), { type: 'map', class: 'map[string]int', id: j('m').id, entries: [['a', 1]] });
    assert.deepEqual(j('p'), { type: 'pointer', to: 'Point', target: { type: 'struct', class: 'Point', id: j('p').target.id, region: 'heap', attrs: { X: 1, Y: 2 } }, path: '' });
    assert.deepEqual(j('pt'), { type: 'struct', class: 'Point', id: j('pt').id, attrs: { X: 3, Y: 4 } });
    assert.deepEqual(j('q'), { type: 'pointer', to: 'int', variable: 'n', frame: 1 });
    assert.equal(j('gp').frame, null, 'パッケージの変数を指すポインタ');
    assert.deepEqual(j('ep'), { type: 'pointer', to: 'int', target: j('arr'), path: '[1]' });
    assert.deepEqual(j('fp'), { type: 'pointer', to: 'int', target: j('pt'), path: '.X' });
    assert.equal(j('nul'), null);
    assert.deepEqual(j('sh'), { type: 'interface', dynamicType: 'Sq', value: { type: 'struct', class: 'Sq', id: j('sh').value.id, attrs: { s: 2 } } });
    assert.equal(j('nilsh'), null, 'nil のインターフェース');
    assert.deepEqual(j('anyv'), { type: 'interface', dynamicType: 'int', value: 7 });
    assert.deepEqual(j('err'), { type: 'interface', dynamicType: '*errors.errorString', value: { type: 'error', message: 'boom' } });
    assert.deepEqual(j('werr').value.wrapped, j('err'));
    assert.deepEqual(j('f'), { type: 'function', name: 'add' });
    assert.deepEqual(j('lam'), { type: 'function', name: 'main.func1' });
    assert.deepEqual(j('ch'), { type: 'chan', class: 'chan int', id: j('ch').id, cap: 2, buffer: [1], closed: false, recvWaiting: [], sendWaiting: [] });
    assert.deepEqual(j('cell').target, { type: 'cell', class: 'int', id: j('cell').target.id, region: 'heap', value: 0 });
    assert.equal(j('nilsl'), null);
    assert.equal(j('nilm'), null);
    for (const k of Object.keys(v)) assert.doesNotThrow(() => JSON.stringify(j(k)), k);
  });

  test(`ADR-012 決定 5（${where}）：箱の id はトレースを通して同じ。同じイベントで 2 度目からは ref。型のついた nil は types で分かる`, () => {
    const { r, ev } = localsOf(VALUES);
    const [e] = L().traceToJSON([ev]);
    const env = e.env[0];
    assert.deepEqual(env.sl.array, { type: 'ref', id: env.arr.id }, 'スライスの元の配列は arr と同じ箱');
    assert.deepEqual(env.ep.target, { type: 'ref', id: env.arr.id });
    assert.equal(e.types.nul, '*int');
    assert.equal(e.types.nilsh, 'Shape');
    assert.equal(e.types.gp, '*int');
    const ids = new Set();
    for (const x of L().traceToJSON(r.trace)) {
      const a = x.env[0]?.arr;
      if (a && a.type === 'array') ids.add(a.id);
    }
    assert.equal(ids.size, 1, `arr の箱の id が変わった：${[...ids]}`);
  });

  test(`ADR-012 決定 6（${where}）：repr は Go の %v の書き方（利用者のメソッドを呼ばない）。typeName は値の型（値だけで決まらない数・nil は null）`, () => {
    const { v } = localsOf(VALUES);
    const cases = { n: ['3', null], big: ['18446744073709551615', null], d: ['0.5', null], inf: ['+Inf', null], nan: ['NaN', null], s: ['hé', null],
      b: ['true', null], arr: ['[1 2 3]', '[3]int'], sl: ['[2]', '[]int'], m: ['map[a:1]', 'map[string]int'], p: ['&{1 2}', '*Point'], pt: ['{3 4}', 'Point'],
      q: ['0xc000010000', '*int'], nul: ['<nil>', null], sh: ['{2}', 'Sq'], nilsh: ['<nil>', null], anyv: ['7', 'int'], err: ['boom', '*errors.errorString'],
      werr: ['wrap: boom', '*fmt.wrapError'], f: ['add', 'func'], ch: [/^0xc/, 'chan int'], nilsl: ['<nil>', null] };
    for (const [k, [s, t]] of Object.entries(cases)) {
      if (s instanceof RegExp) assert.match(L().repr(v[k]), s, k);
      else assert.equal(L().repr(v[k]), s, k);
      assert.equal(L().typeName(v[k]), t, k);
    }
    // String() を持つ型でも呼ばない
    const { v: w } = localsOf(P('\tt := T{1}\n\tdone := 0\n\tfmt.Println(t, done)', ['fmt'], 'type T struct{ n int }\n\nfunc (t T) String() string { return "T!" }\n\n'));
    assert.equal(L().repr(w.t), '{1}');
  });

  test(`ADR-012 決定 7（${where}）：traceToJSON は約束した欄だけを書き、JSON にできる（全部の題材）。types は env の名前の宣言の型。env: false で変数と型を省く`, () => {
    const keys = ['phase', 'nodeType', 'loc', 'end', 'depth', 'callDepth', 'callStack', 'matchIdx', 'env', 'types', 'value', 'flow', 'flows', 'comm', 'races'];
    for (const p of programs().filter(x => x.name.startsWith('samples/'))) {
      const r = L().run(p.src, { stdin: p.stdin });
      assert.ok(['ok', 'runtime-error'].includes(r.status), p.name);
      const t = L().traceToJSON(r.trace);
      assert.equal(t.length, r.trace.length, p.name);
      for (const ev of t) {
        for (const k of Object.keys(ev)) assert.ok(keys.includes(k), `${p.name}: ${k}`);
        if ('value' in ev) assert.equal(ev.phase, 'exit', p.name);
        const names = new Set(ev.env.flatMap(s => Object.keys(s)));
        for (const k of Object.keys(ev.types)) assert.ok(names.has(k), `${p.name}: env にない ${k} の型`);
      }
    }
    const src = P('\tn := 1\n\tz := f(n)\n\tprintln(z)', [], 'var c = 1\n\nfunc f(a int) float64 {\n\tb := int64(a)\n\treturn float64(b)\n}\n\n');
    const t = L().traceToJSON(L().run(src).trace);
    const inF = t.findLast(ev => ev.callStack.at(-1)?.name === 'f' && ev.env[0]?.b !== undefined);
    assert.deepEqual(inF.types, { a: 'int', b: 'int64', c: 'int' });
    assert.deepEqual(inF.callStack[1], { name: 'f', loc: { line: 12, column: 7 }, callId: inF.callStack[1].callId, args: [1] });
    assert.deepEqual(t.findLast(ev => ev.callStack.length === 1 && ev.env[0]?.z !== undefined).types, { n: 'int', z: 'float64', c: 'int' });
    const noEnv = L().traceToJSON(L().run(src).trace, { env: false });
    assert.ok(noEnv.every(ev => !('env' in ev) && !('types' in ev)));
  });
}

const SUM_LOOP = P('\ttotal := 0\n\tfor i := 0; i < 3; i++ {\n\t\ttotal += i\n\t}\n\tprintln(total)');
/** for の各回で止まる場所（humanStep。条件・本体・i++ の式と文） */
const HUMAN_LINES = [4, 5, 5, 6, 5, 5, 5, 6, 5, 5, 5, 6, 5, 5, 5, 8];

const VALUES = P([
  '\tn := 3', '\tvar big uint64 = 18446744073709551615', '\td := 0.5', '\tinf := math.Inf(1)', '\tnan := math.NaN()', '\ts := "hé"',
  '\tbad := string([]byte{0xff})', '\tb := true', "\tr := 'a'", '\tarr := [3]int{1, 2, 3}', '\tsl := arr[1:2]', '\tm := map[string]int{"a": 1}',
  '\tp := &Point{1, 2}', '\tpt := Point{3, 4}', '\tq := &n', '\tgp := &g', '\tep := &arr[1]', '\tfp := &pt.X', '\tvar nul *int', '\tvar sh Shape = Sq{2}',
  '\tvar nilsh Shape', '\tvar anyv any = 7', '\terr := errors.New("boom")', '\twerr := fmt.Errorf("wrap: %w", err)', '\tf := add',
  '\tlam := func(x int) int { return x + n }', '\tch := make(chan int, 2)', '\tch <- 1', '\tcell := new(int)', '\tvar nilsl []int', '\tvar nilm map[string]int',
  '\tdone := 0',
  '\tfmt.Println(n, big, d, inf, nan, s, bad, b, r, arr, sl, m, p, pt, q, gp, ep, fp, nul, sh, nilsh, anyv, err, werr, f(1, 2), lam(1), len(ch), *cell, nilsl, nilm, done)',
].join('\n'), ['errors', 'fmt', 'math'],
'type Point struct {\n\tX, Y int\n}\n\ntype Shape interface{ Area() float64 }\n\ntype Sq struct{ s float64 }\n\nfunc (q Sq) Area() float64 { return q.s * q.s }\n\nvar g = 5\n\nfunc add(a, b int) int { return a + b }\n\n');

// ── 内部が漏れない ──

test('ADR-012 決定 5：全部の題材・テストのプログラムのトレースと panic の値に、表にない値（unknown）とエンジンの内部（JS の関数のソース・内部の印）が出ない。break などの文は値を書かない', () => {
  const kinds = new Set();
  let n = 0;
  const walk = (name, v) => {
    if (v === null || typeof v !== 'object') return;
    assert.ok(v.type !== 'unknown', `${name}: ${JSON.stringify(v).slice(0, 120)}`);
    if (typeof v.type === 'string') kinds.add(v.type);
    Object.values(v).forEach(x => walk(name, x));
  };
  const LEAK = /__g|__type__|=>|function\s*\(|\[native code\]|\[object Object\]/;
  for (const p of programs()) {
    const r = source.run(p.src, { stdin: p.stdin, maxSteps: 2_000_000 });
    n++;
    for (const ev of r.trace) {
      const e = source.traceToJSON([ev])[0];
      const s = JSON.stringify(e);
      assert.doesNotMatch(s, LEAK, `${p.name}: ${s.slice(0, 200)}`);
      if (/^(Break|Continue)Statement$/.test(e.nodeType) && e.phase === 'exit') assert.ok(!('value' in e), `${p.name}: ${e.nodeType}`);
      walk(p.name, e);
    }
    if (r.error && 'value' in r.error) {
      assert.doesNotMatch(JSON.stringify(r.error.value), LEAK, p.name);
      walk(p.name, r.error.value);
    }
    assert.ok(r.error?.type !== 'internal-error', `${p.name}: ${r.error?.message}`);
  }
  assert.ok(n > 400, String(n));
  for (const k of ['array', 'slice', 'map', 'struct', 'pointer', 'interface', 'error', 'function', 'chan', 'cell', 'ref', 'tuple', 'int']) assert.ok(kinds.has(k), k);
});

// ── CLI ──

test('ADR-012 決定 1：CLI（go-interpreter-cli.mjs）は出力・エラー・トレースの JSON を出す。英語は go build・go run の形', () => {
  const prog = join(dir, 'main.go');
  writeFileSync(prog, P('\tvar name string\n\tfmt.Scan(&name)\n\tfmt.Println("hi", name)\n\ta := []int{0, 0}\n\ti := 2\n\tfmt.Println(a[i])', ['fmt']));
  writeFileSync(join(dir, 'main.stdin'), 'Ann\n');
  const runCli = (...args) => spawnSync(process.execPath, [built.cli, ...args], { encoding: 'utf8' });
  const r = runCli(prog, '--trace', join(dir, 'out.json'));
  assert.equal(r.status, 2);
  assert.equal(r.stdout, 'hi Ann\n');
  assert.match(r.stderr, /^panic: runtime error: index out of range \[2\] with length 2 \(line 13\)\n\[trace \d+\]\n$/);
  const out = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
  assert.equal(out.version, VERSION);
  assert.equal(out.status, 'runtime-error');
  assert.ok(out.trace.length > 10 && 'env' in out.trace[0] && 'types' in out.trace[0]);
  assert.match(runCli(prog, '--lang', 'ja').stderr, /^実行時エラー（13行目）: 添字 2 は範囲の外です/);
  writeFileSync(join(dir, 'other.stdin'), 'Bob\n');
  assert.equal(runCli(prog, '--stdin', join(dir, 'other.stdin')).stdout, 'hi Bob\n');
  writeFileSync(prog, P('\tfmt.Println(1)\n\tos.Exit(4)', ['fmt', 'os']));
  assert.equal(runCli(prog).status, 4, '終了コードはプログラムと同じ');
  writeFileSync(prog, P('\tx := 1'));
  const ce = runCli(prog);
  assert.equal(ce.status, 1);
  assert.match(ce.stderr, /^\.\/main\.go:4:2: declared and not used: x\n/);
  assert.match(runCli(prog, '--lang', 'ja').stderr, /^コンパイルエラー（4行目）: /);
  writeFileSync(prog, P('\tprintln("to stderr")\n\tfmt.Println(1)', ['fmt']));
  const ok = runCli(prog, '--no-env', '--no-flows', '--trace', join(dir, 'out.json'));
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, '1\n');
  assert.match(ok.stderr, /^to stderr\n/, 'println は標準エラーへ');
  assert.ok(!('env' in JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')).trace[0]));
  assert.equal(runCli('--version').stdout.trim(), VERSION);
  assert.equal(runCli().status, 2);
  assert.equal(runCli(prog, '--lang', 'fr').status, 2);
  assert.equal(runCli(join(dir, 'none.go')).status, 2);
  assert.equal(runCli(prog, '--stdin', join(dir, 'none.stdin')).status, 2);
  // リポジトリの中の scripts/run.mjs も同じ（CLI の元）
  assert.equal(spawnSync(process.execPath, [join(ROOT, 'scripts/run.mjs'), prog], { encoding: 'utf8' }).stdout, '1\n');
});

// ── 版・Release ──

test('ADR-012：Release の前に、説明の「変更の記録」（どの深さの見出しでもよい）にその版の行があるかを確かめる', () => {
  const doc = (h) => `# t\n\n## 版と変更の記録\n\n${h} 変更の記録\n\n| 版 | 日付 | 内容 |\n|---|---|---|\n| 0.1.0 | 2026-12-12 | 最初 |\n\n## 作る人へ\n\n| 0.2.0 | x | 別の表 |\n`;
  assert.equal(changelogHas(doc('###'), '0.1.0'), true);
  assert.equal(changelogHas(doc('##'), '0.1.0'), true);
  assert.equal(changelogHas(doc('###'), '0.2.0'), false, '変更の記録の外の表の行を数えた');
  assert.equal(changelogHas(doc('###'), '0.1'), false);
  assert.equal(changelogHas('# t\n\n| 0.1.0 | x | y |\n', '0.1.0'), false, '変更の記録の見出しがない');
  assert.equal(changelogHas(read('docs/library.md'), VERSION), true, 'docs/library.md');
  assert.equal(changelogHas(read('docs/library.en.md').replace('### Change log', '### 変更の記録'), VERSION), true);
});

test('ADR-012：版を新しい順に並べる。Release に出していない変更の知らせ（doctor）', () => {
  assert.deepEqual(sortVersions(['0.1.0', '0.10.0', '0.2.1', '0.2.0', '1.0.0']), ['1.0.0', '0.10.0', '0.2.1', '0.2.0', '0.1.0']);
  const fakeGit = ({ tags = '', changed = '', coreThen = 'a', coreNow = 'a' }) => (args) => {
    if (args[0] === 'tag') return tags;
    if (args[0] === 'diff') return changed;
    if (args[0] === 'show') return `INTERP_CORE_REF: ${args[1].startsWith('HEAD') ? coreNow : coreThen}`;
    return null;
  };
  assert.match(unreleasedNote(fakeGit({})), /まだ Release を出していない/);
  assert.match(unreleasedNote(fakeGit({ tags: 'go-interpreter-v0.1.0' })), /go-interpreter-v0\.1\.0 の後、配布物の中身は変わっていない/);
  assert.match(unreleasedNote(fakeGit({ tags: 'go-interpreter-v0.2.0\ngo-interpreter-v0.1.0', changed: 'src/engine/parse.js\nsrc/lib/to-json.js' })), /v0\.2\.0 の後に、Release に出していない変更がある（2 個のファイル）/);
  assert.match(unreleasedNote(fakeGit({ tags: 'go-interpreter-v0.1.0', coreNow: 'b' })), /（共通コアのタグ）/);
});

test('ADR-012 決定 9：前の版と比べる道具は、トレースをイベントごとにハッシュへ足す（1 本の文字列にしない。台帳 XR-058）', () => {
  const text = read('scripts/compare-lib-release.mjs');
  assert.match(text, /for \(const ev of trace\) h\.update\(JSON\.stringify\(lib\.traceToJSON\(\[ev\]\)\[0\]\) \+ '\\n'\)/);
  assert.doesNotMatch(text, /JSON\.stringify\(lib\.traceToJSON\(r\.trace\)\)/);
  // いちばん大きい題材でも落ちない（同じハッシュ）
  const big = programs().map(p => ({ p, r: source.run(p.src, { stdin: p.stdin, maxSteps: 2_000_000 }) })).sort((a, b) => b.r.trace.length - a.r.trace.length)[0];
  assert.equal(traceHash(source, big.r.trace), traceHash(source, big.r.trace));
});

// ── 文書 ──

test('ADR-012 決定 10：標準パッケージの数え上げ（tests/library-limits.json）が今のエンジンと同じで、数が docs/library.md・library.en.md の表と合う', async () => {
  const { classify } = await import('./tools/library-limits.mjs');
  const { names, classified } = JSON.parse(read('tests/library-limits.json'));
  assert.deepEqual(classify(names), classified, 'エンジンが変わった：node tests/tools/library-limits.mjs classify で書き直し、docs/library.md の数を直す');
  const pk = Object.values(classified.packages);
  const count = (pred) => ['supported', 'unsupported', 'undeclared', 'internal-error'].map(k => Object.values(classified.members).reduce((n, g) => n + g[k].filter(pred).length, 0));
  const isMethod = (x) => x.includes('.');
  const want = [
    [String(pk.filter(v => v === 'supported').length), String(pk.filter(v => v === 'unsupported').length), '—'],
    count(x => !isMethod(x)).slice(0, 3).map(String),
    count(isMethod).slice(0, 3).map(String),
  ];
  assert.equal(count(x => !isMethod(x))[3], 0, '関数・型・定数・変数にエンジンの誤りがある');
  const errs = count(isMethod)[3];
  for (const f of ['docs/library.md', 'docs/library.en.md']) {
    const text = read(f);
    const sec = text.slice(text.search(/^### (標準パッケージの数え上げ|Standard package count)/m));
    const rows = [...sec.matchAll(/^\|[^|\n]+\|[^|\n]+\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*([\d—]+)/gm)].slice(0, 3).map(m => [m[1], m[2], m[3]]);
    assert.deepEqual(rows, want, f);
    const m = sec.match(/エンジンの誤り\s*(\d+)|(\d+) engine errors?/);
    assert.equal(Number(m?.[1] ?? m?.[2] ?? 0), errs, `${f}：エンジンの誤りの数`);
  }
});

test('ADR-012 の追記：エンジンの本物の名前の一覧（src/engine/std-names.js）は、go から取り出した名前（tests/library-limits.json）と同じ。本物にある名前を「ない」と言わない', async () => {
  const { STD_MEMBERS, STD_METHODS } = await import('../src/engine/std-names.js');
  const { stdNames } = await import('./tools/library-limits.mjs');
  const { names, classified } = JSON.parse(read('tests/library-limits.json'));
  assert.deepEqual({ members: STD_MEMBERS, methods: STD_METHODS }, stdNames(names), 'node tests/tools/library-limits.mjs std-names で書き直す');
  for (const [path, g] of Object.entries(classified.members)) assert.deepEqual(g.undeclared, [], `${path}：本物にある名前を「ない」と言う`);
});

/** Known Limitations の例（表の 1 つ目の欄のコード）をプログラムにする */
function exampleProgram(code) {
  if (code.startsWith('package ')) return code;
  if (/^(import|type|func|var|const)\b/.test(code)) return `package main\n\n${code}\n`;
  return P(code.split('\n').map(l => `\t${l}`).join('\n'));
}

test('ADR-012 決定 10：docs/library.md・library.en.md に、約束した export がすべて載り、Known Limitations の例は本当に扱えない（日英で同じ並び）', () => {
  const rowsOf = (text) => {
    const sec = text.split(/\n## /).find(s => /^Known Limitations/.test(s));
    assert.ok(sec, 'Known Limitations の節がない');
    return [...sec.matchAll(/^\|\s*`((?:[^`\\]|\\.)+)`\s*\|/gm)].map(m => m[1].replace(/\\(n|t|\|)/g, (_, c) => ({ n: '\n', t: '\t', '|': '|' })[c]));
  };
  const ja = read('docs/library.md');
  const en = read('docs/library.en.md');
  for (const name of API) {
    assert.ok(ja.includes(`\`${name}`), `library.md に ${name} がない`);
    assert.ok(en.includes(`\`${name}`), `library.en.md に ${name} がない`);
  }
  const rows = rowsOf(ja);
  assert.ok(rows.length >= 12, `例が少ない（${rows.length}）`);
  assert.deepEqual(rowsOf(en), rows, '日英で Known Limitations の例の並びが違う');
  for (const code of rows) {
    const r = dist.run(exampleProgram(code));
    assert.notEqual(r.status, 'ok', `扱えないと書いたのに動く：${code}`);
  }
  for (const text of [ja, en]) assert.match(text, new RegExp(`\\| ${VERSION.replace(/\./g, '\\.')} \\|`), '変更の記録に今の版がない');
});

// ── ブラウザ ──

test('ADR-012：ブラウザで配布物を import して、Node と同じ結果になる。利用例（lib/example.html）が表を出す', async () => {
  const { chromium } = await import('playwright');
  const { serveFree } = await import('../scripts/lib/serve-free.mjs');
  copyFileSync(join(ROOT, 'lib/example.html'), join(dir, 'example.html'));
  writeFileSync(join(dir, 'blank.html'), '<!DOCTYPE html><title>blank</title>');
  const srv = await serveFree({ servedir: dir, host: '127.0.0.1', port: 8176 });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${srv.port}/blank.html`);
    for (const name of ['samples/go/14_binary_tree.go', 'samples/go/41_goroutines.go']) {
      const p = programs().find(x => x.name === name);
      assert.ok(p, name);
      const inBrowser = await page.evaluate(async ({ src, stdin }) => {
        const m = await import('./go-interpreter.js');
        const r = m.run(src, { stdin });
        const dbg = m.createDebugger(r);
        let stops = 0;
        for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) stops++;
        return { status: r.status, output: r.output, events: r.trace.length, stops, json: JSON.stringify(m.traceToJSON(r.trace)).length, version: m.VERSION };
      }, p);
      const r = dist.run(p.src, { stdin: p.stdin });
      const dbg = dist.createDebugger(r);
      let stops = 0;
      for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) stops++;
      assert.deepEqual(inBrowser, { status: r.status, output: r.output, events: r.trace.length, stops, json: JSON.stringify(dist.traceToJSON(r.trace)).length, version: VERSION }, name);
    }

    await page.goto(`http://127.0.0.1:${srv.port}/example.html`);
    await page.waitForFunction(() => document.querySelectorAll('#rows tr').length > 0);
    assert.equal(await page.textContent('#status'), 'runtime-error');
    assert.match(await page.textContent('#output'), /^1\n4\n9\nDeadlock: fatal error: all goroutines are asleep - deadlock! \(line 6\)$/);
    assert.ok(await page.locator('#rows tr').count() > 10);
    assert.ok(await page.locator('#rows td', { hasText: 'main.func1' }).count() > 0 || await page.locator('#rows td', { hasText: 'worker' }).count() > 0, 'ゴルーチンの欄がない');
    await page.fill('#code', 'package main\n\nimport "fmt"\n\nfunc main() {\n\tvar n int\n\tfmt.Scan(&n)\n\tfmt.Println(n * 2)\n}\n');
    await page.fill('#stdin', '21');
    await page.click('#run');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('ok'));
    assert.equal(await page.textContent('#status'), 'ok (exit code 0)');
    assert.equal(await page.textContent('#output'), '42');
    assert.match(await page.textContent('#version'), /go-interpreter/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.ctx.dispose();
  }
});

test('ADR-012：サイトのビルドは web/lib/ に利用例と配布物を置く。公開のワークフローは、それを Release に出した版に置き換える', () => {
  const ci = read('.github/workflows/ci.yml');
  const build = ci.indexOf('node scripts/build.mjs');
  const fetch = ci.indexOf('run: node scripts/lib-releases.mjs fetch web/lib');
  const upload = ci.indexOf('uses: actions/upload-pages-artifact');
  assert.ok(build > 0 && fetch > build && upload > fetch, '公開のワークフローが、ビルドのあと・アップロードの前に Release の版を取ってきていない');
  assert.match(ci.slice(build, upload), /if: github\.event_name == 'workflow_dispatch'\n\s+env:\n\s+GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(read('scripts/build.mjs'), /copyFileSync\(join\(ROOT, 'lib\/example\.html'\), join\(libDir, 'example\.html'\)\)/);
  // git に入らない（Release に付ける）
  assert.match(read('.gitignore'), /^dist\/$/m);
  assert.equal(execFileSync('git', ['-C', ROOT, 'check-ignore', 'dist/go-interpreter.js'], { encoding: 'utf8' }).trim(), 'dist/go-interpreter.js');
});
