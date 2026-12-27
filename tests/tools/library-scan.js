/**
 * library-scan.js — 全部の題材とテストのプログラムを、配布物とソースで 1 回ずつ実行して調べる（tests/library.test.js が使う）
 *
 * 題材の数 × 2（配布物・ソース）の仕事を、ワーカーに分けて並べて行う。前は 3 つのテストがそれぞれ全部の題材を
 * 1 つの CPU で順に実行し直していて、ほかの重い確認と重なると 8 分かかった（2026-12-27）。
 * - どちらでも：結果のまとめ（状態・出力・エラー・終了コード・競合・イベントの数・トレースのハッシュ）
 * - ソースだけ：同じトレースの JSON に、表にない値（unknown）・エンジンの内部が出ないか（problems に文で返す）
 * ワーカーはこのファイル自身。カバレッジはワーカーでは測らない：同じ題材は oracle.test.js が、src/lib/ は library.test.js の本体が通す。
 * 測ると 3 倍ほど遅く、結果を合わせるときのぶれ（通っていない行を通ったと数える。scripts/coverage-check.mjs の先頭）も増えた
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { programs, traceHash } from '../../scripts/compare-lib-release.mjs';

/** 並べる数。2・3・4 で 42・34・29 秒、メモリの最大は 390・468・544 MB（2026-12-27。16 コア）。ほかのテストのファイルや、同時に流す確認と取り合わないように 3 */
export const WORKERS = 3;
const MAX_STEPS = 2_000_000;
const LEAK = /__g|__type__|=>|function\s*\(|\[native code\]|\[object Object\]/;

/** 1 つの題材を 1 つの処理系で実行して、まとめる。inspect なら、トレースと panic の値の中身も調べる */
export function scanProgram(lib, p, inspect) {
  const r = lib.run(p.src, { stdin: p.stdin, maxSteps: MAX_STEPS });
  const problems = [];
  const kinds = new Set();
  const walk = (v) => {
    if (v === null || typeof v !== 'object') return;
    if (v.type === 'unknown') problems.push(`表にない値：${JSON.stringify(v).slice(0, 120)}`);
    if (typeof v.type === 'string') kinds.add(v.type);
    Object.values(v).forEach(walk);
  };
  const look = (json, text) => {
    if (LEAK.test(text)) problems.push(`エンジンの内部：${text.slice(0, 200)}`);
    walk(json);
  };
  const trace = traceHash(lib, r.trace, inspect ? (e, text) => {
    look(e, text);
    if (/^(Break|Continue)Statement$/.test(e.nodeType) && e.phase === 'exit' && 'value' in e) problems.push(`${e.nodeType} が値を書いた`);
  } : null);
  if (inspect && r.error && 'value' in r.error) look(r.error.value, JSON.stringify(r.error.value));
  if (inspect && r.error?.type === 'internal-error') problems.push(`エンジンの内部エラー：${r.error.message}`);
  return {
    summary: { status: r.status, output: r.output, stderr: r.stderr, error: r.error, exitCode: r.exitCode, races: r.races, events: r.trace.length, trace },
    problems: problems.slice(0, 5),
    kinds: [...kinds],
  };
}

/**
 * 全部の題材を調べる
 * @param {string} distUrl 配布物の URL
 * @returns {Promise<{ name: string, dist: object, source: object }[]>} 題材の順。dist・source は scanProgram の結果か { thrown: 文 }
 */
export async function scanAll(distUrl) {
  const list = programs();
  const out = list.map(p => ({ name: p.name, dist: null, source: null }));
  const jobs = list.flatMap((_, i) => [[i, 'source'], [i, 'dist']]);
  let next = 0;
  const { NODE_V8_COVERAGE: _, ...env } = process.env;
  const work = () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { libraryScan: distUrl }, env });
    const give = () => w.postMessage(jobs[next++] ?? null);   // null：終わり（ワーカーは自分で終わる）
    w.on('message', (m) => {
      if (!m.ready) out[m.i][m.where] = m.result;
      give();
    });
    w.on('error', fail);
    w.on('exit', (code) => (code === 0 ? done() : fail(new Error(`library-scan のワーカーが終了コード ${code} で終わった`))));
  });
  await Promise.all(Array.from({ length: WORKERS }, work));
  return out;
}

if (!isMainThread && workerData?.libraryScan) {
  const libs = { source: await import('../../src/lib/go-interpreter.js'), dist: await import(workerData.libraryScan) };
  const list = programs();
  parentPort.on('message', (job) => {
    if (job === null) { parentPort.close(); return; }
    const [i, where] = job;
    let result;
    try {
      result = scanProgram(libs[where], list[i], where === 'source');
    } catch (e) {
      result = { thrown: String(e?.stack ?? e).slice(0, 1000) };   // 1 つの題材で落ちても、題材の名前を付けて返す
    }
    parentPort.postMessage({ i, where, result });
  });
  parentPort.postMessage({ ready: true });
}
