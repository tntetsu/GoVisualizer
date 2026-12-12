/**
 * run.mjs — Go のファイルを実行し、出力を表示する。インタープリター単体の CLI（go-interpreter-cli.mjs）の元（ADR-012）
 *
 *   node scripts/run.mjs main.go [入力のファイル] [--stdin 入力のファイル] [--lang en|ja] [--max-steps N] [--trace out.json] [--no-env] [--no-flows]
 *
 * 公開用の層（src/lib/go-interpreter.js）の run() を使う。scripts/build-lib.mjs が、ライブラリを中に含めた 1 ファイルにする。
 * - 標準出力にプログラムの出力、標準エラーに print・println の出力・エラー・イベントの数を出す
 * - エラーは go の形（./main.go:3:14: declared and not used: x、panic: runtime error: …、fatal error: …）
 * - 入力のファイルは fmt.Scan・bufio が読む（第 2 引数か --stdin）。省いても main.go と同じ名前の main.stdin があれば読む
 * - --lang：エラーメッセージの言語（既定 en。ja は初学者向けの日本語の説明）
 * - --max-steps：記録するイベントの数の上限（既定 2,000,000）
 * - --trace：トレースを JSON（traceToJSON の形）でファイルに書く。--no-env で各イベントの変数と型を、--no-flows で流れの写しを省く
 * - 終了コード：正常に終わったらプログラムと同じ（0・os.Exit の引数）、panic・デッドロックは 2（本物のプログラムと同じ）、
 *   構文・コンパイルエラーと上限は 1、使い方の誤りは 2
 */
import * as Go from '../src/lib/go-interpreter.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

/* global __GO_INTERPRETER_BUILD__ */
const NAME = typeof __GO_INTERPRETER_BUILD__ !== 'undefined' ? 'go-interpreter' : 'run.mjs';
const USAGE = `usage: ${NAME} main.go [stdin-file] [--stdin file] [--lang en|ja] [--max-steps N] [--trace out.json] [--no-env] [--no-flows]`;

/**
 * 引数を読む
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const opts = { lang: 'en', maxSteps: 2_000_000, trace: null, env: true, flows: true, files: [], stdin: null, version: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lang') opts.lang = argv[++i];
    else if (a === '--max-steps') opts.maxSteps = Number(argv[++i]);
    else if (a === '--trace') opts.trace = argv[++i];
    else if (a === '--stdin') opts.stdin = argv[++i];
    else if (a === '--no-env') opts.env = false;
    else if (a === '--no-flows') opts.flows = false;
    else if (a === '--version') opts.version = true;
    else if (a.startsWith('--')) return { error: `unknown option: ${a}` };
    else opts.files.push(a);
  }
  if (opts.version) return opts;
  if (!opts.files[0]) return { error: 'no program file' };
  if (!['en', 'ja'].includes(opts.lang)) return { error: `--lang must be en or ja: ${opts.lang}` };
  if (!Number.isInteger(opts.maxSteps) || opts.maxSteps <= 0) return { error: '--max-steps must be a positive integer' };
  if (opts.trace === undefined) return { error: '--trace needs a file name' };
  if (opts.stdin === undefined) return { error: '--stdin needs a file name' };
  return opts;
}

/** エラーの表示（英語は go build・go run の形、日本語は説明に行番号） */
function errorText(r, file, lang) {
  const e = r.error;
  if (r.status === 'syntax-error') {
    if (lang === 'ja') return `${e.type === 'CompileError' ? 'コンパイルエラー' : '構文エラー'}（${e.line}行目）: ${e.message}`;
    return `./${basename(file)}:${e.line}${e.column ? `:${e.column}` : ''}: ${e.message}`;
  }
  if (r.status === 'runtime-error') {
    if (lang === 'ja') return `実行時エラー（${e.line}行目）: ${e.message}`;
    if (e.type === 'Panic' || e.type?.startsWith('RuntimeError:')) return `panic: ${e.message} (line ${e.line})`;
    if (e.type === 'Unsupported') return `./${basename(file)}:${e.line}: ${e.message}`;
    return `${e.message} (line ${e.line})`;
  }
  return e.message;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) {
    console.error(`${opts.error}\n${USAGE}`);
    process.exit(2);
  }
  if (opts.version) {
    console.log(Go.VERSION);
    return;
  }
  const [file, stdinArg] = opts.files;
  if (!existsSync(file)) {
    console.error(`no such file: ${file}\n${USAGE}`);
    process.exit(2);
  }
  const src = readFileSync(file, 'utf8');
  const stdinFile = opts.stdin ?? stdinArg ?? file.replace(/\.go$/, '.stdin');
  if ((opts.stdin ?? stdinArg) && !existsSync(stdinFile)) {
    console.error(`no such file: ${stdinFile}\n${USAGE}`);
    process.exit(2);
  }
  const stdin = existsSync(stdinFile) && stdinFile !== file ? readFileSync(stdinFile, 'utf8') : '';
  const r = Go.run(src, { maxSteps: opts.maxSteps, stdin, lang: opts.lang });
  for (const l of r.output) process.stdout.write(l + '\n');
  if (opts.trace) {
    writeFileSync(opts.trace, JSON.stringify({ version: Go.VERSION, status: r.status, output: r.output, stderr: r.stderr, error: r.error,
      exitCode: r.exitCode, races: r.races, trace: Go.traceToJSON(r.trace, { env: opts.env, flows: opts.flows }) }));
  }
  // print・println は、本物と同じく標準エラーへ
  for (const l of r.stderr) console.error(l);
  if (r.error) console.error(errorText(r, file, opts.lang));
  console.error(`[trace ${r.trace.length}]`);
  process.exitCode = r.status === 'ok' ? r.exitCode : r.status === 'runtime-error' ? 2 : 1;
}

main();
