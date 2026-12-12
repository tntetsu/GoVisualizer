/**
 * doctor.mjs — 開発環境の点検（CppVisualizer の scripts/doctor.mjs を写した。Cpp-HAR-009）
 *
 *   npm run doctor
 *
 * テスト・本物との比較・画面の確認に要るものがそろっているかを調べ、足りなければ直し方を表示する。
 * CI と同じものが手元にあるか（兄弟の worktree のタグ）も調べる。足りないものがあれば終了コード 1。
 * Go と Delve は、管理者の権限なしでホームの下に入れる（docs/start-plan.md 6 節の 2）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { unreleasedNote } from './lib/unreleased.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const PROJECTS = resolve(ROOT, '..');
const sh = (cmd, args, opts = {}) => {
  try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim(); } catch { return null; }
};

let bad = 0;
const check = (label, ok, fix = '') => {
  console.log(`${ok ? '✓' : '✗'} ${label}${ok || !fix ? '' : `\n    → ${fix}`}`);
  if (!ok) bad++;
};

// 処理系（本物との比較。CI の actions/setup-go と同じ版）
const GO_MIN = [1, 27];
const goVer = sh('go', ['env', 'GOVERSION'])?.replace(/^go/, '');
const [major, minor] = (goVer ?? '0.0').split('.').map(Number);
check(`go ${goVer ?? '（ない）'}（${GO_MIN.join('.')} 以上。CI と同じ）`, major > GO_MIN[0] || (major === GO_MIN[0] && minor >= GO_MIN[1]),
  '公式の tar.gz（https://go.dev/dl/）を ~/.local/go に展開し、~/.local/bin/go にリンクする');
const dlvVer = sh('dlv', ['version'])?.match(/Version: (\S+)/)?.[1];
check(`Delve（dlv）${dlvVer ?? '（ない）'}（変数の状態の比較）`, !!dlvVer,
  'go install github.com/go-delve/delve/cmd/dlv@latest して、~/go/bin/dlv を ~/.local/bin/dlv にリンクする');
check('python3（hooks）', !!sh('python3', ['--version']), 'sudo apt install -y python3');
const nodeMajor = Number(process.versions.node.split('.')[0]);
check(`Node.js ${process.versions.node}（22 以上。CI と同じ）`, nodeMajor >= 22, 'Node.js 22 を入れる');
// ループ（scripts/loop.mjs）が使う claude。古いと既定のモデルを API が断る（HAR-006。2.1.142 で断られた）
const CLAUDE_MIN = [2, 1, 280];
const claudeVer = sh('claude', ['--version'])?.match(/^(\d+)\.(\d+)\.(\d+)/);
const cv = claudeVer ? claudeVer.slice(1).map(Number) : null;
const claudeOk = !!cv && (cv[0] - CLAUDE_MIN[0] || cv[1] - CLAUDE_MIN[1] || cv[2] - CLAUDE_MIN[2]) >= 0;
check(`claude ${cv ? cv.join('.') : '（ない）'}（${CLAUDE_MIN.join('.')} 以上。ループの既定のモデル）`, claudeOk, 'claude update');

// 依存（package.json の file: 参照と、兄弟の worktree）
const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');
const latest = claude.match(/時点の最新は、JSInterpreter の `([^`]+)`・`([^`]+)`、JSVisualizer の `([^`]+)`/);
check('CLAUDE.md に、兄弟リポジトリの最新のタグの行がある', !!latest);
const siblings = [
  ['../JSInterpreter-core（共通コア、feature/interp-core）', join(PROJECTS, 'JSInterpreter-core'), latest?.[1], 'node_modules/js-interpreter'],
  ['../JSVisualizer-multilang（画面、feature/multilang）', join(PROJECTS, 'JSVisualizer-multilang'), latest?.[3], 'node_modules/js-visualizer'],
];
for (const [label, dir, tag, link] of siblings) {
  check(`${label} がある`, existsSync(dir), 'git worktree で作る（CLAUDE.md「関連リポジトリ」）');
  if (!existsSync(dir)) continue;
  const linked = existsSync(join(ROOT, link)) && realpathSync(join(ROOT, link)) === realpathSync(dir);
  check(`  ${link} がそこを指す`, linked, 'npm install');
  if (tag) {
    const has = sh('git', ['-C', dir, 'merge-base', '--is-ancestor', tag, 'HEAD']) !== null;
    check(`  CLAUDE.md の最新のタグ ${tag} を含む（CI と同じか、それより新しい）`, has, `git -C ${dir} fetch --tags && git -C ${dir} pull`);
  }
}
check('node_modules（このリポジトリの依存）', existsSync(join(ROOT, 'node_modules')), 'npm install');

// 画面の確認（Playwright のブラウザ）
let chromiumOk = false;
try {
  const { chromium } = await import('playwright');
  chromiumOk = existsSync(chromium.executablePath());
} catch { /* 入っていない */ }
check('Playwright の Chromium（画面のテスト・撮影）', chromiumOk, 'npx playwright install chromium');

// ハーネス（7 つの hook。docs/harness/README.md。loop-guard.py は段階 L で足した）
check('hooks の設定（.claude/settings.json）', existsSync(join(ROOT, '.claude/settings.json')));
for (const h of ['protect-production.py', 'command-guard.py', 'commit-gate.py', 'cross-repo-ledger.py', 'handoff-gate.py', 'handoff-show.py', 'loop-guard.py']) {
  check(`  hook ${h}`, existsSync(join(ROOT, '.claude/hooks', h)));
}

// インタープリター単体（ADR-012）：Release に出していない変更の知らせ（足りないものには数えない）
console.log(`ℹ インタープリター単体：${unreleasedNote((args) => sh('git', ['-C', ROOT, ...args]))}`);

console.log(bad ? `\n${bad} 個が足りない（→ の直し方を見る）` : '\nすべてそろっている');
process.exit(bad ? 1 : 0);
