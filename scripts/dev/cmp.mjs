/**
 * cmp.mjs — ディレクトリの .go をすべて、本物の Go とエンジンで動かして比べ、一覧にする（確認用。テストは tests/oracle.test.js・
 * tests/compile-errors.test.js）
 *
 *   node scripts/dev/cmp.mjs tests/cases samples/go tests/compile-errors
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runGoReal } from '../../tests/tools/go-oracle.js';
import { runGo } from '../../src/engine/go-debugger.js';
for (const dir of process.argv.slice(2)) for (const f of readdirSync(dir).filter(x => x.endsWith('.go')).sort()) {
  const src = readFileSync(join(dir, f), 'utf8');
  const sf = join(dir, f.replace(/\.go$/, '.stdin'));
  const stdin = existsSync(sf) ? readFileSync(sf, 'utf8') : '';
  const real = runGoReal(src, stdin);
  let mine;
  try { const r = runGo(src, { stdin, maxSteps: 2_000_000 }); mine = { out: Buffer.from(r.stdout).toString(), code: r.exitCode }; }
  catch (e) { mine = { out: Buffer.from(e.stdout ?? []).toString(), code: e.exitCode ?? -1, err: e.cause?.go ?? e.go ?? e.message, msg: e.message }; }
  if (real.compileError) {
    const first = real.errors[0];
    const ok = mine.err && first && (mine.msg.includes(`（${first.line}行目）`)) && mine.err.split('\n')[0] === first.message;
    console.log(ok ? 'OK ' : 'NG ', f, 'compile:', first?.line, first?.message, '| mine:', mine.msg?.split('\n')[0], mine.err);
    continue;
  }
  const ok = mine.out === real.stdout.toString() && mine.code === real.exitCode;
  console.log(ok ? 'OK ' : 'NG ', f, ok ? '' : `\n  real(${real.exitCode}): ${JSON.stringify(real.stdout.toString()).slice(0, 300)}\n  mine(${mine.code}): ${JSON.stringify(mine.out).slice(0, 300)} ${mine.err ?? ''} ${mine.msg ?? ''}`);
}
