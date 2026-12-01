/**
 * compile-errors.test.js — 構文エラー・コンパイルエラーを本物の go build と比べる（行と文面）
 *
 * tests/compile-errors/*.go・tests/syntax-errors/*.go は、誤りを 1 つだけ含むプログラム。本物の最初のエラーの行と文面
 * （./main.go:行:桁: の後ろ。続きの行（\thave …）は比べない）を、エンジンのエラーの行と英語の文面と比べる。
 * 桁は比べない（本物は誤りの種類ごとに桁の取り方が違う。Phase 2 で決める）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runGoReal, hasGo } from './tools/go-oracle.js';
import { parse } from '../src/engine/parse.js';
import { check } from '../src/engine/check.js';
import { messageToEnglish } from '../src/engine/messages-en.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

for (const sub of ['tests/compile-errors', 'tests/syntax-errors']) {
  const dir = join(ROOT, sub);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter(x => x.endsWith('.go')).sort()) {
    test(`本物と同じ行・文面のエラー: ${sub}/${f}`, { skip: !hasGo() && 'go がない' }, () => {
      const src = readFileSync(join(dir, f), 'utf8');
      const real = runGoReal(src);
      assert.ok(real.errors.length > 0, `本物がエラーにしない：${f}`);
      const first = real.errors[0];
      let err = null;
      try { check(parse(src)); } catch (e) { err = e; }
      assert.ok(err, 'エンジンがエラーにしない');
      assert.equal(err.loc.line, first.line, `行が違う：${err.message}`);
      assert.equal(err.go.split('\n')[0], first.message);
      // 英語表示の文面（画面の切り替え）にも本物の文面が入っている
      assert.ok(messageToEnglish(err.message)?.includes(first.message));
      // 日本語の説明は、英語の文面そのままではない（初学者向けの説明がある）
      assert.ok(!err.message.includes(first.message), `日本語の説明がない：${err.message}`);
    });
  }
}
