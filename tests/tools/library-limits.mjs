/**
 * library-limits.mjs — 標準パッケージの名前を本物の go から取り出し、エンジンの「使える」「まだ対応していません」「どちらにもない」に
 * 振り分ける（ADR-012 決定 11。CppVisualizer の同じ名前の道具（gcc -aux-info・gdb の ptype）の Go 版）
 *
 *   node tests/tools/library-limits.mjs extract    # go のある手元でだけ：go list std と go/doc（tests/tools/stdnames）で名前を取り出し、
 *                                                  # 本物で通ることを go build で確かめてから、振り分けて tests/library-limits.json に書く
 *                                                  # 本物の名前の一覧 src/engine/std-names.js も書き直す
 *   node tests/tools/library-limits.mjs classify   # 名前はそのまま、今のエンジンで振り分け直して書く（エンジンを変えたとき）
 *
 * 振り分け（1 つの名前ごとに、小さなプログラムをエンジンに渡して、返る答えで決める）：
 * - パッケージ：import しただけのプログラム。通る → supported、Unsupported → unsupported
 * - 使えるパッケージの関数・定数・変数：`_ = pkg.Name`（定数は `const _ = pkg.Name`）、型：`var _ pkg.Name`、
 *   メソッド：`var x pkg.Type` のあと `x.Method()`。答えが
 *   - `undefined: pkg.Name`・`has no field or method` → **undeclared**（本物にある名前を「ない」と言う。誤解を招く文面）
 *   - Unsupported → unsupported
 *   - internal-error → internal-error
 *   - ほか（通る・引数の数などの誤り）→ supported（エンジンはその名前を知っている）
 * テスト（tests/library.test.js）は、固定した結果が今のエンジンの振り分けと同じことと、docs/library.md の数と合うことを確かめる。
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from '../../src/lib/go-interpreter.js';
import { PACKAGES } from '../../src/engine/packages.js';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const OUT = join(ROOT, 'tests/library-limits.json');

/** import の名前（パス の最後。math/rand/v2 は rand） */
const pkgName = (path) => {
  const parts = path.split('/');
  return /^v\d+$/.test(parts.at(-1)) ? parts.at(-2) : parts.at(-1);
};

const program = (path, body) => `package main\n\nimport "${path}"\n\nfunc main() {\n\t${body}\n}\n`;

/** 1 つの名前の、エンジンでの扱い */
function probe(path, n) {
  const p = pkgName(path);
  let body;
  if (n.kind === 'method') body = `var x ${p}.${n.recv}\n\tx.${n.name}()`;
  else if (n.kind === 'type') body = `var _ ${p}.${n.name}${n.generic ? '[int]' : ''}`;
  else if (n.kind === 'const') body = `const _ = ${p}.${n.name}`;
  else body = `_ = ${p}.${n.name}`;
  const r = run(program(path, body));
  if (r.status === 'internal-error') return 'internal-error';
  if (r.error?.type === 'Unsupported') return 'unsupported';
  const m = r.error?.message ?? '';
  if (m === `undefined: ${p}.${n.name}` || m.includes(`has no field or method ${n.name}`)) return 'undeclared';
  return 'supported';
}

/** 名前の一覧を、今のエンジンで振り分ける */
export function classify(names) {
  const out = { packages: {}, members: {} };
  for (const path of names.packages) {
    const r = run(`package main\n\nimport _ "${path}"\n\nfunc main() {\n}\n`);
    out.packages[path] = r.status === 'ok' ? 'supported' : r.error?.type === 'Unsupported' ? 'unsupported' : r.status;
  }
  for (const [path, list] of Object.entries(names.members)) {
    const groups = { supported: [], unsupported: [], undeclared: [], 'internal-error': [] };
    for (const n of list) groups[probe(path, n)].push(n.kind === 'method' ? `${n.recv}.${n.name}` : n.name);
    out.members[path] = groups;
  }
  return out;
}

/** 本物で、名前を使う 1 つのプログラムが通るか（通らない名前を除いて返す） */
function verifyWithGo(path, list) {
  const p = pkgName(path);
  const dir = mkdtempSync(join(tmpdir(), 'golimits-'));
  try {
    const lines = list.map((n) => {
      if (n.kind === 'method' || n.generic) return null;   // メソッドと総称の名前は、go/doc の宣言から取ったものをそのまま使う
      if (n.kind === 'type') return `var _ ${p}.${n.name}`;
      if (n.kind === 'const') return `const _ = ${p}.${n.name}`;
      return `_ = ${p}.${n.name}`;
    });
    const file = join(dir, 'main.go');
    writeFileSync(file, program(path, lines.filter(Boolean).join('\n\t')));
    try {
      execFileSync('go', ['build', '-o', join(dir, 'x'), file], { stdio: 'pipe' });
      return list;
    } catch (e) {
      // 通らない行の名前を除く（go のエラーは main.go:行:桁）
      const bad = new Set([...String(e.stderr).matchAll(/main\.go:(\d+):/g)].map(m => Number(m[1])));
      let line = 6;
      return list.filter((n, i) => (lines[i] === null ? true : !bad.has(line++)));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** go から名前を取り出す（go list std と go/doc） */
function extract() {
  const packages = execFileSync('go', ['list', 'std'], { encoding: 'utf8' }).split('\n')
    .filter(p => p && !/(^|\/)(internal|vendor)(\/|$)/.test(p)).sort();
  const supported = packages.filter(p => PACKAGES[p]);
  const raw = JSON.parse(execFileSync('go', ['run', join(ROOT, 'tests/tools/stdnames/main.go'), ...supported], { encoding: 'utf8', cwd: ROOT }));
  const members = {};
  for (const p of supported) members[p] = verifyWithGo(p, raw[p]);
  return { go: execFileSync('go', ['env', 'GOVERSION'], { encoding: 'utf8' }).trim(), packages, members };
}

/**
 * エンジンが持つ本物の名前の一覧（src/engine/std-names.js）の中身。使えるパッケージの、本物にある名前すべて。
 * エンジンは、知らない名前がここにあれば「ない」でなく「まだ対応していません」と言う（ADR-012 の追記）
 */
export function stdNames(names) {
  const members = {}, methods = {};
  for (const [path, list] of Object.entries(names.members)) {
    members[path] = list.filter(n => n.kind !== 'method').map(n => n.name).sort();
    for (const n of list.filter(x => x.kind === 'method')) (methods[`${path}.${n.recv}`] ??= []).push(n.name);
  }
  for (const k of Object.keys(methods)) methods[k].sort();
  return { members, methods };
}

const STD_NAMES = join(ROOT, 'src/engine/std-names.js');

function writeStdNames(names) {
  const { members, methods } = stdNames(names);
  const obj = (o) => `{\n${Object.entries(o).map(([k, v]) => `  '${k}': ${JSON.stringify(v).replace(/"/g, "'").replace(/','/g, "', '")},`).join('\n')}\n}`;
  writeFileSync(STD_NAMES, `/**
 * std-names.js — 使える標準パッケージの、本物の go にある名前（${names.go}）。tests/tools/library-limits.mjs extract が書く（手で直さない）
 *
 * 検査は、パッケージの知らない名前がここにあれば「ない」（undefined: strings.Cut）でなく「まだ対応していません」と言う。
 * 本物にある名前を「ない」と言うと、学習者が自分の誤りだと思うため（ADR-012 の追記。CppVisualizer の ADR-030 と同じ考え方）
 */

/** パッケージ → 関数・型・定数・変数の名前 */
export const STD_MEMBERS = ${obj(members)};

/** パッケージ.型 → メソッドの名前 */
export const STD_METHODS = ${obj(methods)};
`);
}

function write(names) {
  writeFileSync(OUT, `${JSON.stringify({ names, classified: classify(names) }, null, 1)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const cmd = process.argv[2];
  if (cmd === 'extract') { const names = extract(); writeStdNames(names); write(names); }
  else if (cmd === 'classify') write(JSON.parse(readFileSync(OUT, 'utf8')).names);
  else if (cmd === 'std-names') writeStdNames(JSON.parse(readFileSync(OUT, 'utf8')).names);
  else {
    console.error('使い方：node tests/tools/library-limits.mjs extract | classify | std-names');
    process.exit(2);
  }
  const { classified } = JSON.parse(readFileSync(OUT, 'utf8'));
  const pk = Object.values(classified.packages);
  console.log(`パッケージ：使える ${pk.filter(v => v === 'supported').length}・まだ ${pk.filter(v => v === 'unsupported').length}（全 ${pk.length}）`);
  for (const [p, g] of Object.entries(classified.members)) {
    console.log(`${p}：使える ${g.supported.length}・まだ ${g.unsupported.length}・どちらにもない ${g.undeclared.length}・エンジンの誤り ${g['internal-error'].length}`);
  }
}
