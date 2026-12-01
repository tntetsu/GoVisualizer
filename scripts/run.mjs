/**
 * run.mjs — Go のファイルを GoVisualizer のエンジンで実行し、出力を表示する（確認用）
 *
 *   node scripts/run.mjs main.go [入力のファイル]     # 入力のファイルは fmt.Scan が読む（入力欄の内容）
 *
 * 標準出力にプログラムの出力（バイトのまま）、標準エラーにエラーとトレースの長さ・終了コードを出す。
 * 終了コードはプログラムと同じにする（パニックは 2）。
 */
import { runGo } from '../src/engine/go-debugger.js';
import { readFileSync } from 'node:fs';

const src = readFileSync(process.argv[2], 'utf8');
try {
  const { trace, stdout, exitCode } = runGo(src, { stdin: process.argv[3] ? readFileSync(process.argv[3], 'utf8') : '', maxSteps: 2_000_000 });
  process.stdout.write(Buffer.from(stdout));
  console.error(`[trace ${trace.length}] [exit ${exitCode}]`);
  process.exitCode = exitCode;
} catch (e) {
  if (e.stdout) process.stdout.write(Buffer.from(e.stdout));
  console.error(e.cause?.go ?? e.go ?? '', '\n' + e.message);
  process.exitCode = e.exitCode ?? 1;
}
