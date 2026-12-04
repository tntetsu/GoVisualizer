/**
 * race-report.js — 本物の `go run -race` の報告を読む（ADR-009 の 3・5。データ競合の候補の比べ方）
 *
 * `go build -race` でビルドし、`GOMAXPROCS=1` で動かして、報告（WARNING: DATA RACE）ごとに
 * 「今の読み書き（行）」と「前の読み書き（行）」の組を取り出す。行は、スタックのうち main.go の最初の行。
 * 本物は同じ場所・同じスタックの組の報告を 1 つにまとめるので、比べるときは組の文字列の集まり（重なりなし）にする。
 * 結果は tests/.cache/ に、Go の版とソースのハッシュで残す。
 * 注意：-race でビルドすると、本物のスケジューラーは順をわざとばらつかせる（runtime/proc.go の randomizeScheduler）。
 * `GOMAXPROCS=1` でもふつうの実行と順が変わる（105 の例では、ふつうは動かないゴルーチンが動く）ので、
 * 比べる例（名前に _race_・_norace_）は、どの順でも同じ報告になるものにする（作ったときに 15 回ずつ動かして確かめた）
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { goVersionString } from './go-oracle.js';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const CACHE = join(ROOT, 'tests/.cache');

/**
 * 報告の文字列を読む
 * @param {string} stderr
 * @returns {{ write: boolean, line: number, prev: { write: boolean, line: number } }[]}
 */
export function parseRaceReport(stderr) {
  const out = [];
  for (const block of stderr.split(/^={18}$/m)) {
    if (!block.includes('WARNING: DATA RACE')) continue;
    const access = (re) => {
      const m = block.match(re);
      if (!m) return null;
      const rest = block.slice(m.index + m[0].length);
      const line = rest.match(/main\.go:(\d+)/);
      return { write: m[1].toLowerCase() === 'write', line: line ? Number(line[1]) : 0 };
    };
    const cur = access(/^(Read|Write) at /m);
    const prev = access(/^Previous (read|write) at /m);
    if (cur && prev) out.push({ ...cur, prev });
  }
  return out;
}

/** 組を比べる形の文字列にする（「read 16 / write 16」） */
export const raceKey = (r) => `${r.write ? 'write' : 'read'} ${r.line} / ${r.prev.write ? 'write' : 'read'} ${r.prev.line}`;

/** 組の文字列の集まり（重なりなし・並べた） */
export const raceKeys = (races) => [...new Set(races.map(raceKey))].sort();

/**
 * @param {string} source
 * @returns {{ races: object[], exitCode: number, stdout: string }}
 */
export function runGoRace(source) {
  const key = createHash('sha256').update(`race-v1\0${goVersionString()}\0`).update(source).digest('hex').slice(0, 24);
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `race-${key}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const dir = mkdtempSync(join(tmpdir(), 'gov-race-'));
  try {
    writeFileSync(join(dir, 'main.go'), source);
    const env = { ...process.env, GOTOOLCHAIN: 'local', GOFLAGS: '-mod=mod', GO111MODULE: 'auto' };
    const c = spawnSync('go', ['build', '-race', '-o', 'prog', 'main.go'], { cwd: dir, encoding: 'utf8', env });
    if (c.status !== 0) throw new Error(`go build -race に失敗：${c.stderr}`);
    const r = spawnSync(join(dir, 'prog'), [], { timeout: 20_000, cwd: dir, encoding: 'utf8', env: { ...process.env, GOMAXPROCS: '1' } });
    const result = { races: parseRaceReport(r.stderr), exitCode: r.status ?? -1, stdout: r.stdout };
    writeFileSync(cacheFile, JSON.stringify(result));
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
