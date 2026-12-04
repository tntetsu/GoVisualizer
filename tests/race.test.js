/**
 * データ競合の候補（ADR-009 の 3）：エンジンが記録した組（イベントの races）を、本物の `go run -race` の報告と比べる。
 * 比べるのは tests/cases/ と samples/go/ の名前に _race_（競合のある例）・_norace_（ない例）を含む例（サンプルの 44 も。2026-12-04）。
 * 組は「今の読み書きの行 / 前の読み書きの行」の集まり（tests/tools/race-report.js）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hasGo } from './tools/go-oracle.js';
import { runGoRace, parseRaceReport, raceKeys } from './tools/race-report.js';
import { runGo } from '../src/engine/go-debugger.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const CASES = join(ROOT, 'tests/cases');
const DIRS = [CASES, join(ROOT, 'samples/go')];

/** エンジンが記録した競合の候補（全部のイベントの races） */
const mineRaces = (src) => runGo(src, { maxSteps: 2_000_000 }).trace.flatMap(e => e.races ?? []);

for (const [dir, f] of DIRS.flatMap(d => readdirSync(d).filter(x => /_(no)?race_/.test(x) && x.endsWith('.go')).sort().map(x => [d, x]))) {
  test(`データ競合の候補が本物の -race と同じ: ${f}`, { skip: !hasGo() && 'go がない' }, () => {
    const src = readFileSync(join(dir, f), 'utf8');
    const real = runGoRace(src);
    const mine = mineRaces(src);
    assert.deepEqual(raceKeys(mine), raceKeys(real.races));
    // 名前と本物が合っている（競合のある例は本物も報告し、終了コード 66）
    if (f.includes('_norace_')) assert.equal(real.races.length, 0);
    else { assert.ok(real.races.length > 0); assert.equal(real.exitCode, 66); }
  });
}

test('競合の候補の中身：場所の名前・流れ・前の読み書き', () => {
  const src = readFileSync(join(CASES, '125_race_counter.go'), 'utf8');
  const [r, ...rest] = mineRaces(src);
  assert.equal(rest.length, 0, '同じ場所は最初の 1 組だけ');
  assert.equal(r.name, 'count');
  assert.equal(r.write, false);
  assert.equal(r.line, 16);
  assert.equal(r.prev.write, true);
  assert.equal(r.prev.line, 16);
  assert.notEqual(r.flow, r.prev.flow);
  assert.equal(r.loc.line, 16);
});

test('ゴルーチンが 1 つの間は追わない・競合がなければ races は付かない', () => {
  const r = runGo('package main\n\nimport "fmt"\n\nfunc main() {\n\tx := 1\n\tx++\n\tfmt.Println(x)\n}\n');
  assert.ok(r.trace.every(e => e.races === undefined));
});

test('-race の報告を読む：main のゴルーチン・スタックの main.go の最初の行・報告でない塊は飛ばす', () => {
  const text = [
    'hello', '==================', 'WARNING: DATA RACE',
    'Write at 0x00c00001815f by main goroutine:', '  main.main()', '      /tmp/x/main.go:15 +0xbe', '',
    'Previous read at 0x00c00001815f by goroutine 8:', '  runtime.foo()', '      /usr/go/src/runtime/x.go:3 +0x1', '  main.main.func1()', '      /tmp/x/main.go:12 +0x2e', '',
    'Goroutine 8 (finished) created at:', '  main.main()', '      /tmp/x/main.go:11 +0xa4', '==================',
    'Found 1 data race(s)',
  ].join('\n');
  const races = parseRaceReport(text);
  assert.deepEqual(races, [{ write: true, line: 15, prev: { write: false, line: 12 } }]);
  assert.deepEqual(raceKeys([...races, ...races]), ['write 15 / read 12']);
  assert.deepEqual(parseRaceReport('==================\nWARNING: DATA RACE\nRead at 0x1 by goroutine 2:\n==================\n'), []);
});
