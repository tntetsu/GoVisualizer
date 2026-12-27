/**
 * compare-lib-release.mjs — 前に Release に出した配布物と今のソースで、トレースを比べる（ADR-012 決定 10。
 * CppVisualizer の同じ名前のファイルの写し。PyVisualizer の library-plan.md 7.1 節の 2。JavaVisualizer の 0.1.1 の形）
 *
 *   node scripts/compare-lib-release.mjs                        # いちばん新しい Release の版と比べる（gh で取ってくる）
 *   node scripts/compare-lib-release.mjs --base 0.1.0           # 版を指定する
 *   node scripts/compare-lib-release.mjs --base <dir>           # 手元の配布物（dir の中の go-interpreter*.js）と比べる
 *
 * 全部の題材とテストのプログラム（samples/go・tests/cases・tests/compile-errors・tests/syntax-errors）を、英語と日本語で実行し、
 * 結果の状態・出力・標準エラー・エラー・終了コード・データ競合・イベントの数・humanStep の止まる所・traceToJSON の形のトレースを比べる。
 * 違いがあれば、新しい版を出すときに PATCH（形が変わったら MINOR）を上げ、docs/library.md の「変更の記録」に違いを書く。
 * 違いがあれば終了コード 1。比べるのは約束した形（traceToJSON）なので、エンジンの内部の表現が変わっただけでは違いにならない。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as current from '../src/lib/go-interpreter.js';
import { downloadRelease, releasedVersions } from './lib-releases.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

/** 比べるプログラム（題材とテストのプログラム。入力は同じ名前の .stdin） */
export function programs() {
  const out = [];
  for (const d of ['samples/go', 'tests/cases', 'tests/compile-errors', 'tests/syntax-errors']) {
    const dir = join(ROOT, d);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter(x => x.endsWith('.go')).sort()) {
      const stdinFile = join(dir, f.replace(/\.go$/, '.stdin'));
      out.push({ name: `${d}/${f}`, src: readFileSync(join(dir, f), 'utf8'), stdin: existsSync(stdinFile) ? readFileSync(stdinFile, 'utf8') : '' });
    }
  }
  return out;
}

/** 1 つのプログラムの結果を、比べる形にまとめる */
export function summarize(lib, { src, stdin }, lang) {
  const r = lib.run(src, { stdin, lang, maxSteps: 2_000_000 });
  const dbg = lib.createDebugger(r);
  const stops = [];
  for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) stops.push(dbg.cursor);
  return {
    status: r.status,
    output: r.output,
    stderr: r.stderr,
    error: r.error,
    exitCode: r.exitCode,
    races: r.races,
    events: r.trace.length,
    stops,
    trace: traceHash(lib, r.trace),
  };
}

/**
 * traceToJSON の形のトレースのハッシュ。イベントごとに足す（traceToJSON はイベントごとに書くので、まとめて書いたのと同じ。
 * 大きいトレースは 1 本の文字列にすると JS の文字列の上限を超える。台帳 XR-058。Go は各イベントに flows も書く）
 * each：イベントごとに、JSON の形とその文字列を渡す（中身も調べるテストが、同じ JSON を作り直さないように。tests/tools/library-scan.js）
 */
export function traceHash(lib, trace, each = null) {
  const h = createHash('sha256');
  for (const ev of trace) {
    const json = lib.traceToJSON([ev])[0];
    const text = JSON.stringify(json);
    h.update(text + '\n');
    each?.(json, text);
  }
  return h.digest('hex').slice(0, 16);
}

/**
 * 2 つの配布物（またはソース）で、全部のプログラムを比べる。違いの一覧を返す
 * @param {object} base
 * @param {object} now
 */
export function compareLibs(base, now, list = programs()) {
  const diffs = [];
  for (const p of list) {
    for (const lang of ['en', 'ja']) {
      const a = summarize(base, p, lang);
      const b = summarize(now, p, lang);
      const fields = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      if (fields.length) diffs.push({ name: `${p.name} (${lang})`, fields, before: a, after: b });
    }
  }
  return diffs;
}

/** dir の中の配布物（版の付いたものでも付いていないものでも） */
function libIn(dir) {
  const f = readdirSync(dir).find(x => /^go-interpreter(-\d+\.\d+\.\d+)?\.js$/.test(x));
  if (!f) throw new Error(`${dir} に go-interpreter*.js がない`);
  return join(dir, f);
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--base');
  const baseArg = i >= 0 ? args[i + 1] : null;
  let tmp = null;
  let file;
  if (!baseArg || /^\d+\.\d+\.\d+$/.test(baseArg)) {
    const version = baseArg ?? releasedVersions()[0];
    if (!version) {
      console.log('Release に出した版がまだない（比べる相手がない）');
      return;
    }
    tmp = mkdtempSync(join(tmpdir(), 'goi-release-'));
    file = downloadRelease(version, tmp);
  } else {
    file = libIn(resolve(baseArg));
  }
  try {
    const base = await import(pathToFileURL(file).href);
    console.log(`前：${base.VERSION}（${file}）／ 後：今のソース（${current.VERSION}）`);
    const list = programs();
    const diffs = compareLibs(base, current, list);
    for (const d of diffs) {
      console.log(`✗ ${d.name}：${d.fields.join('・')} が違う`);
      if (d.fields.includes('output')) console.log(`    前：${JSON.stringify(d.before.output).slice(0, 200)}\n    後：${JSON.stringify(d.after.output).slice(0, 200)}`);
      if (d.fields.includes('error')) console.log(`    前：${JSON.stringify(d.before.error)}\n    後：${JSON.stringify(d.after.error)}`);
      if (d.fields.includes('stops')) console.log(`    止まる所の数：${d.before.stops.length} → ${d.after.stops.length}`);
      if (d.fields.includes('events')) console.log(`    イベントの数：${d.before.events} → ${d.after.events}`);
    }
    const total = list.length * 2;
    console.log(diffs.length ? `${diffs.length} 件が違う（全 ${total} 件）。新しい版を出すなら、docs/library.md の変更の記録に書く` : `${total} 件すべて同じ`);
    process.exitCode = diffs.length ? 1 : 0;
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main();
