/**
 * oracle.test.js — 本物の Go と比べる（標準出力・標準エラー出力のバイト列と終了コード、パニックの文面）
 *
 * tests/cases/*.go と samples/go/*.go を、本物の go build で作って実行した結果と、エンジンの結果で比べる。
 * 入力は同じ名前の .stdin。標準エラー出力（log・fmt.Fprint*(os.Stderr)・組み込みの print・println。ADR-016）も比べる。
 * パニックで終わるもの（終了コード 2）は、標準エラー出力のうちプログラムが書いた分（panic: の行の前まで）と、その次の 1 行（panic: …）を比べる。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runGoReal, hasGo } from './tools/go-oracle.js';
import { runGo } from '../src/engine/go-debugger.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const dirs = ['tests/cases', 'samples/go'].map(d => join(ROOT, d)).filter(existsSync);

/** エンジンの標準エラー出力（バイトを 1 文字ずつ持つ文字列）を UTF-8 として読む */
const errText = (s) => Buffer.from(s ?? '', 'latin1').toString('utf8');

/** エンジンで実行（パニックは ExecutionError。終了コード 2） */
function runMine(src, stdin) {
  try {
    const r = runGo(src, { stdin, maxSteps: 2_000_000 });
    return { stdout: Buffer.from(r.stdout), stderr: errText(r.stderr), exitCode: r.exitCode, panic: null };
  } catch (e) {
    if (!e.cause) throw e;
    return { stdout: Buffer.from(e.stdout ?? []), stderr: errText(e.stderr), exitCode: e.exitCode, panic: e.cause.go?.split('\n')[0] ?? null };
  }
}

for (const dir of dirs) {
  for (const f of readdirSync(dir).filter(x => x.endsWith('.go')).sort()) {
    test(`本物の Go と同じ出力・終了コード: ${dir.slice(ROOT.length + 1)}/${f}`, { skip: !hasGo() && 'go がない' }, () => {
      const src = readFileSync(join(dir, f), 'utf8');
      const stdinFile = join(dir, f.replace(/\.go$/, '.stdin'));
      const stdin = existsSync(stdinFile) ? readFileSync(stdinFile, 'utf8') : '';
      const real = runGoReal(src, stdin);
      assert.equal(real.compileError, null, `本物がビルドできない：${real.compileError}`);
      if (real.unstable && !f.includes('_anyorder')) {
        // 食い違った出力も載せる（CI でだけ揺れたとき、手元で再現しなくても違いが分かる。HAR-015 の追記）
        assert.fail('本物の出力が実行ごとに変わる（同期で決まらない順に頼っている）。名前に _anyorder を付けて、行を並べ替えて比べるか、同期で順を決める（HAR-014・HAR-015）'
          + `\n── 1 回目 ──\n${real.stdout.toString('utf8')}── 違った回 ──\n${real.unstableOutput ?? '（記録なし）'}`);
      }
      const mine = runMine(src, stdin);
      // 名前に _anyorder：出力の順がスケジューラーまかせ（同期のないゴルーチン）。本物でもマシンの速さで順が変わるので、
      // 行を並べ替えて比べる（HAR-014。ADR-009 の 5 の追記）
      const lines = (b) => b.toString('utf8').split('\n').sort().join('\n');
      if (f.includes('_anyorder')) assert.equal(lines(mine.stdout), lines(real.stdout));
      else assert.equal(mine.stdout.toString('utf8'), real.stdout.toString('utf8'));
      assert.equal(mine.exitCode, real.exitCode);
      if (real.exitCode === 2) {
        // 本物の標準エラー出力は、プログラムが書いた分の後ろに、panic の文面とスタックが続く
        assert.equal(real.stderr.slice(0, mine.stderr.length), mine.stderr, '標準エラー出力（panic の前まで）');
        assert.equal(mine.panic, real.stderr.slice(mine.stderr.length).split('\n')[0]);
      } else if (f.includes('_anyorder')) assert.equal(lines(Buffer.from(mine.stderr)), lines(Buffer.from(real.stderr)), '標準エラー出力');
      else assert.equal(mine.stderr, real.stderr, '標準エラー出力');
    });
  }
}
