/**
 * docs.test.js — 文書の約束を機械で調べる（CppVisualizer の tests/docs.test.js を写した。Cpp-HAR-016・021・022）
 *
 * CLAUDE.md・ADR・計画書に文章で書いた約束のうち、機械で確かめられるもの：
 * - 「利用者に見える例」のある ADR には、tests/adr-examples.test.js に同じ番号のテストがある（CLAUDE.md「テスト」）
 * - 開発計画書のフェーズの表で「済み」の Phase には、報告書（docs/phaseN-report.md）がある
 * - CLAUDE.md・docs/ の文書が指す、このリポジトリのファイル（リンク・`…` で書いたパス）が実在する
 * - ハーネスの記録（docs/harness/HAR-*.md）が、索引（docs/harness/README.md）にすべて載っている
 * - ADR の写しが最新の ADR まで追いついている印・引継ぎと CLAUDE.md のステータスの大きさ（Cpp-HAR-021）
 * - 他のリポジトリに回した課題に台帳の番号がある（Cpp-HAR-016）・ハーネスの写しの印
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
// 兄弟のリポジトリ（台帳・CppVisualizer）は、git の本体の作業ツリーの隣で探す。わざと壊す確認（mutation）の一時的な作業ツリー
// （/tmp の下）から ../ で探すと見つからず、テストが飛ばされて壊したことを見逃した（段階 S の初回の mutation:check）
const PROJECTS = dirname(dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim()));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const ls = (d) => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)) : []);
const adrFiles = () => ls('docs/adr').filter(x => /^ADR-\d+/.test(x));

test('「利用者に見える例」のある ADR には、同じ番号の例のテストがある', () => {
  const tests = existsSync(join(ROOT, 'tests/adr-examples.test.js')) ? read('tests/adr-examples.test.js') : '';
  const missing = [];
  for (const f of adrFiles()) {
    const n = f.match(/^(ADR-\d+)/)[1];
    if (read(`docs/adr/${f}`).includes('## 利用者に見える例') && !tests.includes(`'${n} 例`)) missing.push(n);
  }
  assert.deepEqual(missing, []);
});

test('開発計画書で「済み」の Phase には、報告書がある', () => {
  const plan = read('docs/development-plan.md');
  assert.match(plan, /^\| \*\*S\. /m, 'フェーズの表が読めない（表の形が変わった？）');
  const done = [...plan.matchAll(/^\| \*\*(\d+)\. [^|]*\|.*\| \*\*済み/gm)].map(m => m[1]);
  for (const n of done) assert.ok(existsSync(join(ROOT, `docs/phase${n}-report.md`)), `docs/phase${n}-report.md がない`);
});

/** 文書の中の、このリポジトリのファイルへの参照（マークダウンのリンクと、`…` で書いたパス） */
function referencedPaths(file, { backticks = true } = {}) {
  const text = read(file);
  const out = [];
  for (const m of text.replace(/`[^`\n]*`/g, '').matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    const target = m[1];
    if (/^[a-z]+:/.test(target)) continue;   // URL
    const p = resolve(dirname(join(ROOT, file)), target);
    if (p.startsWith(ROOT + '/')) out.push(p.slice(ROOT.length + 1));
  }
  for (const m of backticks ? text.matchAll(/`((?:\.claude|\.github|scripts|src|tests|docs|samples)\/[A-Za-z0-9_./-]+)`/g) : []) {
    if (/[*<>]|NNN|phaseN|\.local\./.test(m[1])) continue;   // 型（tests/*.test.js・HAR-NNN・phaseN）・手元だけのファイル
    // 直前に兄弟リポジトリの名前があるパスは、そのリポジトリのファイル（「CppVisualizer の `scripts/…`」）
    const before = text.slice(Math.max(0, m.index - 60), m.index);
    if (/(Py|Java|Cpp|JS)Visualizer|JSInterpreter|BhvVisualizer|agentic-coding-notes|画面（|画面の|作業ブランチ/.test(before)) continue;   // agentic-coding-notes：Cpp-HAR-022
    out.push(m[1].replace(/\/$/, ''));
  }
  return out;
}

test('CLAUDE.md・docs/ の文書が指す、このリポジトリのファイルが実在する', () => {
  const files = ['CLAUDE.md', 'docs/handoff.md', 'docs/sources-of-truth.md', 'docs/development-plan.md',
    ...ls('docs/harness').map(f => `docs/harness/${f}`),
    ...adrFiles().map(f => `docs/adr/${f}`),
    ...ls('docs').filter(f => /^phase\d+-report\.md$/.test(f)).map(f => `docs/${f}`)];
  // 作るまでの予定のもの（作ったら、ここから外す。docs/development-plan.md の写す予定の表）
  const planned = new Set(['scripts/build.mjs', 'scripts/run.mjs', 'scripts/capture-dom.mjs', 'scripts/capture-spike.mjs', 'scripts/check-siblings.mjs',
    'scripts/shot.mjs', 'tests/adr-examples.test.js', 'tests/messages-en.test.js', 'tests/precedence.test.js',
    'tests/eval-order.test.js', 'tests/manual.test.js']);
  // 後で消したファイル（その時の記録・報告書が名前を残す）。消したことを git に入れたものだけ（消し忘れの名前は通さない）
  const removed = new Set([
    'scripts/lib/js-dom-compare.mjs', 'scripts/lib/site-dom-compare.mjs',   // check-siblings.mjs に入れた（Cpp-HAR-039・HAR-021）
  ].filter(p => !existsSync(join(ROOT, p))));
  // エンジン（src/）は Phase 0 で作る。src/ ができたら、この行を消す
  const engineLater = (p) => p.startsWith('src/') && !existsSync(join(ROOT, 'src'));
  // .gitignore に当たる場所（tests/.cache/ など）は、テストを流すうちに作られる。あるかどうかが流す順で変わるので、調べない
  // （HAR-012：ADR-004 の tests/.cache/ が、CI でテストの順が変わったときだけ「ない」になった）
  // ディレクトリだけに当たる書き方（tests/.cache/）もあるので、末尾に / を付けた形でも調べる
  const ignored = (p) => [p, `${p}/`].some(q => { try { execFileSync('git', ['check-ignore', '-q', '--no-index', q], { cwd: ROOT }); return true; } catch { return false; } });
  const missing = [];
  for (const f of files) {
    for (const p of referencedPaths(f)) {
      if (!existsSync(join(ROOT, p)) && !planned.has(p) && !removed.has(p) && !engineLater(p) && !ignored(p)) missing.push(`${f} → ${p}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('ハーネスの記録（HAR）は、すべて索引に載っている', () => {
  const index = read('docs/harness/README.md');
  const missing = ls('docs/harness').filter(f => /^HAR-\d+/.test(f) && !index.includes(`(${f})`));
  assert.deepEqual(missing, []);
});

// ── 正の文書と写し・引継ぎの大きさ（docs/sources-of-truth.md。Cpp-HAR-021） ──

test('Cpp-HAR-021：ADR の写しは、最新の ADR まで反映済みの印がある（ADR を足したら、写しを読んで印を上げる）', () => {
  const section = read('docs/sources-of-truth.md').split('## 2.')[1].split('\n## ')[0];
  const copies = [...section.matchAll(/^- `([^`]+)`/gm)].map(m => m[1]);
  assert.ok(copies.length >= 3, '写しの一覧が読めない');
  // ADR がまだない（段階 S）ときは ADR-000 を印にする
  const latest = Math.max(0, ...adrFiles().map(f => Number(f.match(/^ADR-(\d+)/)[1])));
  const stale = [];
  for (const f of copies) {
    const m = read(f).match(/<!-- 反映済み: ADR-(\d+) -->/);
    if (!m || Number(m[1]) !== latest) stale.push(`${f}: ${m ? `ADR-${m[1]}` : '印がない'}（最新は ADR-${String(latest).padStart(3, '0')}）`);
  }
  assert.deepEqual(stale, [], 'docs/sources-of-truth.md の 2 節');
});

test('Cpp-HAR-021：引継ぎは今の状態だけ（「0.」の節が 1 つ・80 行まで）。CLAUDE.md のステータスに経緯を書き足さない', () => {
  const handoff = read('docs/handoff.md');
  assert.equal(handoff.match(/^## 0/gm)?.length, 1, '古い「0. 最新」は docs/handoff-history.md の先頭へ移す');
  assert.ok(handoff.split('\n').length <= 80, `docs/handoff.md が ${handoff.split('\n').length} 行（80 行まで）`);
  const status = read('CLAUDE.md').split('\n').find(l => l.startsWith('**現在のステータス**'));
  assert.ok(status, 'CLAUDE.md に **現在のステータス** の行がない');
  assert.ok(status.length <= 600, `CLAUDE.md のステータスが ${status.length} 字（600 字まで。経緯は開発計画書の表に）`);
});

// ── 他のリポジトリに関わる課題の台帳（../agentic-coding-notes/cross-repo/。Cpp-HAR-016） ──

/** 他のリポジトリ（画面・共通コア・兄弟）に触れる書き方 */
const OTHER_REPO = /画面（|画面の変更|画面の側|JSVisualizer|共通コア|JSInterpreter|PyVisualizer|JavaVisualizer|CppVisualizer|作業ブランチ|JS 版/;
const LEDGER = join(PROJECTS, 'agentic-coding-notes/cross-repo');
const reportsAndAdrs = () => [
  ...ls('docs').filter(f => /^phase\d+-report\.md$/.test(f)).map(f => `docs/${f}`),
  ...adrFiles().map(f => `docs/adr/${f}`),
];

test('報告書・ADR の「残った課題」「影響」で他のリポジトリに触れる行は、台帳の番号（XR-NNN）か「このリポジトリで直す」を書く', () => {
  const missing = [];
  for (const f of reportsAndAdrs()) {
    let section = '';
    read(f).split('\n').forEach((line, i) => {
      if (line.startsWith('## ')) section = line;
      if (!/残った課題|影響/.test(section) || !line.startsWith('- ') || !OTHER_REPO.test(line)) return;
      if (/XR-\d{3}|このリポジトリで直す|変わらない/.test(line)) return;
      missing.push(`${f}:${i + 1}: ${line.slice(0, 60)}…`);
    });
  }
  assert.deepEqual(missing, [], '台帳（../agentic-coding-notes/cross-repo/）に 1 件 1 ファイルで載せ、その番号を書く');
});

test('文書が参照する台帳の番号（XR-NNN）は、台帳にある', { skip: !existsSync(LEDGER) && '台帳が手元にない（CI・ほかの PC）' }, () => {
  const have = new Set(readdirSync(LEDGER).map(f => f.match(/^(XR-\d{3})-/)?.[1]).filter(Boolean));
  const docs = ['CLAUDE.md', ...reportsAndAdrs(), 'docs/handoff.md'];
  const missing = new Set();
  for (const f of docs) for (const [id] of read(f).matchAll(/XR-\d{3}/g)) if (!have.has(id)) missing.add(`${f}: ${id}`);
  assert.deepEqual([...missing], []);
});

// ── ハーネスの写し（正は CppVisualizer。docs/sources-of-truth.md） ──

const CPP_HARNESS = join(PROJECTS, 'CppVisualizer/docs/harness');
// 向こうでコミット済みの HAR の一番大きい番号。作業ツリーのファイルを数えると、別のセッションが書きかけの HAR（まだ写せない）で
// こちらのコミットが止まった（Cpp-HAR-039 が未コミットのとき。HAR-020）
const latestCommittedHar = (harnessDir) => Math.max(0, ...execFileSync('git', ['ls-tree', '--name-only', 'HEAD', '.'], { cwd: harnessDir, encoding: 'utf8' })
  .split('\n').map(f => Number(f.match(/^HAR-(\d+)/)?.[1] ?? 0)));

test('HAR の印の相手は、向こうでコミット済みの HAR だけ（書きかけの HAR は数えない。HAR-020）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'har-latest-'));
  try {
    const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: dir, stdio: 'pipe' });
    git('init', '-q');
    mkdirSync(join(dir, 'docs/harness'), { recursive: true });
    writeFileSync(join(dir, 'docs/harness/HAR-001-a.md'), '# a\n');
    git('add', '.'); git('commit', '-q', '-m', 'a');
    writeFileSync(join(dir, 'docs/harness/HAR-002-b.md'), '# b\n');
    assert.equal(latestCommittedHar(join(dir, 'docs/harness')), 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ハーネスの写しは、CppVisualizer の最新の HAR まで読んだ印がある（向こうに HAR が増えたら、要るかを読んで印を上げる）',
  { skip: !existsSync(CPP_HARNESS) && 'CppVisualizer が手元にない（CI・ほかの PC）' }, () => {
    const m = read('docs/harness/README.md').match(/<!-- 反映済み: Cpp-HAR-(\d+) -->/);
    assert.ok(m, 'docs/harness/README.md の先頭に <!-- 反映済み: Cpp-HAR-NNN --> がない');
    const latest = latestCommittedHar(CPP_HARNESS);
    assert.equal(Number(m[1]), latest, `CppVisualizer の HAR-${String(latest).padStart(3, '0')} まで読み、こちらに要るものを写してから印を上げる`);
  });
