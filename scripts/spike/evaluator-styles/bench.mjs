/**
 * bench.mjs — 評価器の 4 つの形を比べる（ADR-005 の案の材料）
 *
 *   node scripts/spike/evaluator-styles/bench.mjs
 *
 * 1. 同じ結果か（出力・イベントの列）  2. 速さ（イベントを記録する・しない）  3. 再帰の深さの上限
 * 4. ゴルーチン（決まった順序の切り替え・デッドロック）  5. 入力を待って止まる（ライブ実行）  6. コードの行数
 * 参考に、今のエンジン（src/engine。共通コアの Recorder で変数をすべて写す）の速さも測る。
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { load, NeedInput } from './common.mjs';
import * as A from './sync.mjs';
import * as B1 from './gen.mjs';
import * as B2 from './tramp.mjs';
import * as C from './stack.mjs';
import { runGo } from '../../../src/engine/go-debugger.js';

const DIR = new URL('.', import.meta.url).pathname;
const src = (f) => readFileSync(`${DIR}programs/${f}`, 'utf8');
const STYLES = { 'A 同期の再帰': null, 'B1 ジェネレーター（yield*）': B1, 'B2 ジェネレーター＋トランポリン': B2, 'C 明示的なスタック': C };

/** 1 つの形で最後まで動かす */
function runStyle(name, prog, opts = {}) {
  if (name.startsWith('A')) return A.run(prog, opts);
  const m = STYLES[name];
  const { sch, w, rec } = m.start(prog, opts);
  const r = sch.run();
  if (r.status !== 'done') throw new Error(r.status);
  return { out: w.out, events: rec.events };
}

const hash = (events) => createHash('sha1').update(JSON.stringify(events)).digest('hex').slice(0, 10);
function time(fn, reps = 5) {
  const ts = [];
  for (let i = 0; i < reps; i++) { const t = performance.now(); fn(); ts.push(performance.now() - t); }
  ts.sort((a, b) => a - b);
  return ts[Math.floor(reps / 2)];
}

console.log('## 1・2. 同じ結果か・速さ（ミリ秒、5 回の中央値）\n');
console.log('| プログラム | 形 | 出力 | イベントの数（ハッシュ） | 記録あり | 記録なし |');
console.log('|---|---|---|---|---|---|');
for (const f of ['fib.go', 'loop.go']) {
  const prog = load(src(f));
  for (const name of Object.keys(STYLES)) {
    const r = runStyle(name, prog);
    const tOn = time(() => runStyle(name, prog));
    const tOff = time(() => runStyle(name, prog, { trace: false }));
    console.log(`| ${f} | ${name} | ${r.out.join(' ')} | ${r.events.length}（${hash(r.events)}） | ${tOn.toFixed(0)} | ${tOff.toFixed(0)} |`);
  }
  const tReal = time(() => runGo(src(f).replace(/fmt\.Println/g, 'fmt.Println'), { maxSteps: 50_000_000 }), 3);
  console.log(`| ${f} | （参考）今のエンジン | | | ${tReal.toFixed(0)} | |`);
}

console.log('\n## 3. 再帰の深さの上限（sum(n) が動く最大の n。記録あり）\n');
console.log('| 形 | 上限 |');
console.log('|---|---|');
const deepSrc = src('deep.go');
const okAt = (name, n) => { try { runStyle(name, load(deepSrc.replace('DEPTH', String(n)))); return true; } catch { return false; } };
for (const name of Object.keys(STYLES)) {
  let lo = 1, hi = 200_000;
  if (okAt(name, hi)) { console.log(`| ${name} | ${hi} 以上 |`); continue; }
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (okAt(name, mid)) lo = mid; else hi = mid; }
  console.log(`| ${name} | ${lo} |`);
}
{
  let lo = 1, hi = 5000;
  const ok = (n) => { try { runGo(deepSrc.replace('DEPTH', String(n)), { maxSteps: 50_000_000 }); return true; } catch { return false; } };
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (ok(mid)) lo = mid; else hi = mid; }
  console.log(`| （参考）今のエンジン | ${lo} |`);
}

console.log('\n## 4. ゴルーチン（決まった順序の切り替え）\n');
for (const name of Object.keys(STYLES)) {
  const prog = load(src('pingpong.go'));
  let res;
  try { const r = runStyle(name, prog); res = `出力 ${r.out.join(' / ')}（イベント ${r.events.length}、ハッシュ ${hash(r.events)}）`; } catch (e) { res = `動かない：${e.message}`; }
  let dl;
  try { runStyle(name, load(src('deadlock.go'))); dl = '見つけない'; } catch (e) { dl = e.message.startsWith('fatal') ? '見つける' : `—（${e.message.slice(0, 30)}…）`; }
  console.log(`- ${name}：${res}。デッドロック：${dl}`);
}

console.log('\n## 5. 入力を待って止まる（ライブ実行。入力 5・7・0 を 1 つずつ渡す）\n');
const inputs = [5, 7, 0];
{
  // A：足りなくなったら最初から実行し直す
  const prog = load(src('input.go'));
  let given = [], runs = 0, events = 0, r;
  for (;;) {
    runs++;
    try { r = A.run(prog, { input: given }); events += r.events.length; break; } catch (e) {
      if (!(e instanceof NeedInput)) throw e;
      given = [...given, inputs[given.length]];
    }
  }
  console.log(`- A 同期の再帰：最初から ${runs} 回実行し直した（出力 ${r.out.join(' ')}）`);
}
for (const name of Object.keys(STYLES).slice(1)) {
  const prog = load(src('input.go'));
  const { sch, w } = STYLES[name].start(prog);
  let stops = 0, st;
  while ((st = sch.run()).status === 'input') { stops++; w.input.push(inputs[stops - 1]); }
  console.log(`- ${name}：${stops} 回止まって入力を待ち、続きから動いた（出力 ${w.out.join(' ')}）`);
}

console.log('\n## 6. コードの行数（評価器の部分。共有の部品 common.mjs・sched.mjs は除く）\n');
for (const [f, name] of [['sync.mjs', 'A'], ['gen.mjs', 'B1'], ['tramp.mjs', 'B2'], ['stack.mjs', 'C']]) {
  const lines = readFileSync(`${DIR}${f}`, 'utf8').split('\n').filter(l => l.trim() && !l.trim().startsWith('*') && !l.trim().startsWith('/**') && !l.trim().startsWith('//')).length;
  console.log(`- ${name}（${f}）：${lines} 行`);
}
