/**
 * precedence.test.js — 演算子の優先順位・結合の向き・前置と後置を、乱数で作った大量の式で本物の Go と比べる
 *
 * `@lezer/go` の式の木は優先順位を誤る（x + f(y) を (x + f)(y)、*p.x を (*p).x と読む）ので、parse.js が式の骨組みを
 * 読み直している（ADR-001）。この読み直しの誤りを見つけるためのテスト（CppVisualizer・JavaVisualizer の同じ名前のテストと
 * 同じ考え方）。
 *
 * - 整数の式：二項演算子すべて（+ - * / % & | ^ &^ << >>）・前置（- ^ + *）・後置（s[i]・f(x)・p.X・q.s[i]）。Go の優先順位の
 *   表で要るかっこだけを付ける。割り算の右は nz(…)（0 なら 1 を返す関数）、シフトの右は 0〜7 の定数
 * - 真偽の式：比べる演算子（両側は整数の式）・&&・||・!
 * - あふれは本物と同じく折り返す（int は 64 ビット）。乱数の種は決めておく（いつも同じ式）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGoReal, hasGo } from './tools/go-oracle.js';
import { runGo } from '../src/engine/go-debugger.js';

const PREC = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 3, '<=': 3, '>': 3, '>=': 3, '+': 4, '-': 4, '|': 4, '^': 4, '*': 5, '/': 5, '%': 5, '<<': 5, '>>': 5, '&': 5, '&^': 5 };
const INT_OPS = ['+', '-', '*', '/', '%', '&', '|', '^', '&^', '<<', '>>'];
const CMP_OPS = ['==', '!=', '<', '<=', '>', '>='];

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 式の木 → Go の文字列（要るかっこだけ） */
function show(e) {
  switch (e.k) {
    case 'leaf': return e.text;
    case 'un': {
      const a = show(e.arg);
      const wrapped = e.arg.k === 'bin' ? `(${a})` : a;
      return /^[-+^*!&]/.test(wrapped) ? `${e.op} ${wrapped}` : `${e.op}${wrapped}`;
    }
    case 'post': return e.fmt(e.arg.k === 'bin' || e.arg.k === 'un' ? `(${show(e.arg)})` : show(e.arg));
    case 'bin': {
      const p = PREC[e.op];
      const l = show(e.left), r = show(e.right);
      const lw = e.left.k === 'bin' && PREC[e.left.op] < p ? `(${l})` : l;
      const rw = e.right.k === 'bin' && PREC[e.right.op] <= p ? `(${r})` : r;
      return `${lw} ${e.op} ${rw}`;
    }
  }
  return '?';
}

function genInt(R, depth) {
  const pick = (xs) => xs[Math.floor(R() * xs.length)];
  if (depth <= 0 || R() < 0.2) {
    const leaves = ['a', 'b', 'c', 'd', 'e', String(Math.floor(R() * 10)), `s[${Math.floor(R() * 5)}]`, 'p.X', '*q', 'big'];
    return { k: 'leaf', text: pick(leaves) };
  }
  const r = R();
  if (r < 0.15) return { k: 'un', op: pick(['-', '^', '+']), arg: genInt(R, depth - 1) };
  if (r < 0.25) {
    const kind = pick(['call', 'index', 'field']);
    if (kind === 'call') return { k: 'leaf', text: `f(${show(genInt(R, depth - 1))})` };
    if (kind === 'index') return { k: 'leaf', text: `s[ix(${show(genInt(R, depth - 1))})]` };
    return { k: 'leaf', text: `${pick(['p', 'arr[1]'])}.${pick(['X', 'Y'])}` };
  }
  const op = pick(INT_OPS);
  const left = genInt(R, depth - 1);
  if (op === '/' || op === '%') return { k: 'bin', op, left, right: { k: 'leaf', text: `nz(${show(genInt(R, depth - 1))})` } };
  if (op === '<<' || op === '>>') return { k: 'bin', op, left, right: { k: 'leaf', text: String(Math.floor(R() * 8)) } };
  return { k: 'bin', op, left, right: genInt(R, depth - 1) };
}

function genBool(R, depth) {
  const pick = (xs) => xs[Math.floor(R() * xs.length)];
  if (depth <= 0 || R() < 0.35) return { k: 'bin', op: pick(CMP_OPS), left: genInt(R, 2), right: genInt(R, 2) };
  const r = R();
  if (r < 0.2) return { k: 'un', op: '!', arg: genBool(R, depth - 1), boolParen: true };
  return { k: 'bin', op: pick(['&&', '||']), left: genBool(R, depth - 1), right: genBool(R, depth - 1) };
}

/** ! の後の比べる式にはかっこが要る（!a < b は (!a) < b） */
function showBool(e) {
  if (e.k === 'un') { const a = showBool(e.arg); return e.arg.k === 'bin' ? `!(${a})` : `!${a}`; }
  if (e.k === 'bin' && (e.op === '&&' || e.op === '||')) {
    const p = PREC[e.op];
    const l = showBool(e.left), r = showBool(e.right);
    const lw = e.left.k === 'bin' && PREC[e.left.op] < p ? `(${l})` : l;
    const rw = e.right.k === 'bin' && PREC[e.right.op] <= p ? `(${r})` : r;
    return `${lw} ${e.op} ${rw}`;
  }
  return show(e);
}

function program(seed, nInt, nBool) {
  const R = rng(seed);
  const lines = [];
  for (let i = 0; i < nInt; i++) lines.push(`\tfmt.Println(${show(genInt(R, 4))})`);
  for (let i = 0; i < nBool; i++) lines.push(`\tfmt.Println(${showBool(genBool(R, 3))})`);
  return `package main

import "fmt"

type P struct{ X, Y int }

func f(x int) int { return x*3 - 1 }

func nz(x int) int {
	if x == 0 {
		return 1
	}
	return x
}

func ix(x int) int {
	if x < 0 {
		x = -x
	}
	return x % 5
}

func main() {
	a, b, c, d, e := 7, -3, 12, 5, -20
	big := 1 << 40
	s := []int{4, -1, 9, 2, 6}
	p := &P{3, -8}
	arr := [2]P{{1, 2}, {10, -4}}
	n := 11
	q := &n
${lines.join('\n')}
}
`;
}

test('演算子の優先順位・結合の向き・前置と後置が本物の Go と同じ（乱数の式 1,500 個）', { skip: !hasGo() && 'go がない' }, () => {
  const src = program(20261201, 1000, 500);
  const real = runGoReal(src);
  assert.equal(real.compileError, null, real.compileError);
  const mine = runGo(src, { maxSteps: 20_000_000 });
  const realLines = real.stdout.toString().split('\n');
  const mineLines = Buffer.from(mine.stdout).toString().split('\n');
  const exprs = src.split('\n').filter(l => l.startsWith('\tfmt.Println('));
  const diffs = [];
  for (let i = 0; i < exprs.length; i++) if (realLines[i] !== mineLines[i]) diffs.push(`${exprs[i].trim()} → 本物 ${realLines[i]}、エンジン ${mineLines[i]}`);
  assert.deepEqual(diffs.slice(0, 5), []);
});

export { program };
