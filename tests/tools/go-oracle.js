/**
 * go-oracle.js — 本物の Go でビルド・実行した結果（比較テストの正解）
 *
 * `go build` でビルドし（本物の go run と同じ。終了コードを取るため、go run を使わずに実行する）、標準出力（バイト）・
 * 標準エラー・終了コードを返す。入力（fmt.Scan）は同じ名前の .stdin を渡す。
 * 結果は tests/.cache/ に、Go の版・ソース・入力のハッシュで残す。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const CACHE = join(ROOT, 'tests/.cache');

let goVersion = null;
/** go version（キャッシュの鍵に入れる） */
export function goVersionString() {
  if (goVersion === null) {
    const r = spawnSync('go', ['version'], { encoding: 'utf8' });
    goVersion = r.status === 0 ? r.stdout.trim() : 'none';
  }
  return goVersion;
}

/** go が使えるか */
export const hasGo = () => goVersionString() !== 'none';

const goEnv = () => ({ ...process.env, GOTOOLCHAIN: 'local', GOFLAGS: '-mod=mod', GO111MODULE: 'auto' });

/**
 * @param {string} source
 * @param {string} [stdin]
 * @param {{ gcflags?: string, keepBinary?: string }} [opts]
 * @returns {{ compileError: string|null, errors: {line: number, column: number, message: string}[], stdout: Buffer, stderr: string, exitCode: number }}
 *   errors：コンパイルエラーの行（./main.go:行:桁: 文面。続きの行（\thave …）は文面に含めない）
 */
export function runGoReal(source, stdin = '') {
  const key = createHash('sha256').update(`v1\0${goVersionString()}\0`).update(source).update('\0').update(stdin).digest('hex').slice(0, 24);
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `go-${key}.json`);
  if (existsSync(cacheFile)) {
    const c = JSON.parse(readFileSync(cacheFile, 'utf8'));
    return { ...c, stdout: Buffer.from(c.stdout, 'base64') };
  }
  const dir = mkdtempSync(join(tmpdir(), 'gov-'));
  try {
    writeFileSync(join(dir, 'main.go'), source);
    const c = spawnSync('go', ['build', '-o', 'prog', 'main.go'], { cwd: dir, encoding: 'utf8', env: goEnv() });
    let result;
    if (c.status !== 0) {
      const errors = [...c.stderr.matchAll(/^\.\/main\.go:(\d+):(\d+): (.*)$/gm)].map(m => ({ line: Number(m[1]), column: Number(m[2]), message: m[3] }));
      result = { compileError: c.stderr, errors, stdout: Buffer.alloc(0), stderr: '', exitCode: -1 };
    } else {
      // ゴルーチンの順を本物の GOMAXPROCS=1 の順にそろえて、出力の順まで比べる（ADR-009 の 5）。
      // ゴルーチンを使わないプログラムの結果は変わらないので、前に残した結果（キャッシュ）もそのまま使える
      const r = spawnSync(join(dir, 'prog'), [], { input: stdin, timeout: 20_000, cwd: dir, env: { ...process.env, GOMAXPROCS: '1' } });
      result = { compileError: null, errors: [], stdout: r.stdout, stderr: r.stderr.toString().replaceAll(dir, '.'), exitCode: r.status ?? -1 };
    }
    writeFileSync(cacheFile, JSON.stringify({ ...result, stdout: result.stdout.toString('base64') }));
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
