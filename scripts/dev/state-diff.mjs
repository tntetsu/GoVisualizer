/**
 * state-diff.mjs — 変数の状態の変化の列（本物の Delve とエンジン）の、最初の違いを見せる（確認用。テストは tests/line-state.test.js）
 *
 *   node scripts/dev/state-diff.mjs tests/cases/05_structs.go
 *   DLV_DEBUG=1 node scripts/dev/state-diff.mjs …   # Delve が止まった所も表示する（キャッシュを消してから）
 */
import { readFileSync } from 'node:fs';
import { runGo } from '../../src/engine/go-debugger.js';
import { stateChanges } from '../../tests/tools/state-changes.js';
import { dlvChanges } from '../../tests/tools/dlv-states.js';
const src = readFileSync(process.argv[2], 'utf8');
const real = await dlvChanges(src);
const mine = stateChanges(runGo(src, { maxSteps: 2e6 }).trace);
if (real.error) console.log('ERR', real.error);
let i = 0;
while (i < Math.max(real.changes.length, mine.length) && real.changes[i] === mine[i]) i++;
console.log(`一致 ${i} / real ${real.changes.length} / mine ${mine.length}`);
for (let k = Math.max(0, i - 3); k < i + 6; k++) console.log(k === i ? '>>' : '  ', (real.changes[k] ?? '').padEnd(60), '|', mine[k] ?? '');
