/**
 * common.mjs — 評価器の形の試作（ADR-005 の案）で、4 つの形が共有する部品
 *
 * 対象は Go の小さな部分集合：関数・再帰・:=・=・+=・++・if・3 つの部分の for・return・整数の演算・fmt.Println。
 * ゴルーチンとチャネルは、構文の変換（src/engine/parse.js）がまだ読まないので、組み込み関数で代わりにする：
 *   spawn(f, 引数…)（go f(…)）・newChan()（make(chan int)）・send(ch, v)（ch <- v）・recv(ch)（<-ch）・readInt()（入力を待つ）
 * 型の検査はしない（値は JS の数）。変数は関数ごとに 1 つの表（ブロックのスコープは試作では省く）。
 * 4 つの形は、同じ所でイベント（enter・exit）を記録し、同じ所でゴルーチンを切り替える（文に入った所と、チャネルで待つ所）。
 */
import { parse } from '../../../src/engine/parse.js';

export function load(src) {
  const ast = parse(src);
  const funcs = new Map();
  for (const d of ast.body) if (d.type === 'FunctionDeclaration') funcs.set(d.id.name, d);
  return { ast, funcs };
}

/** イベントの記録（共通コアの Recorder の軽い代わり：ノードの種類・行・いまのフレームの変数の写し） */
export class Rec {
  constructor({ on = true, max = 20_000_000 } = {}) { this.events = []; this.on = on; this.max = max; }
  ev(n, phase, frame) {
    if (!this.on) return;
    if (this.events.length >= this.max) throw new Error('イベントが多すぎる');
    this.events.push({ t: n.type, p: phase, l: n.loc.line, g: frame?.g ?? 0, v: frame ? { ...frame.vars } : null });
  }
}

export const STATEMENTS = new Set(['VariableDeclaration', 'ExpressionStatement', 'IfStatement', 'ForStatement', 'ReturnStatement']);

export class Ret { constructor(v) { this.v = v; } }

export function literal(n) {
  if (n.type === 'Identifier' && (n.name === 'true' || n.name === 'false')) return n.name === 'true';
  return typeof n.value === 'bigint' ? Number(n.value) : n.value;
}

export function binop(op, a, b) {
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return Math.trunc(a / b);
    case '%': return a % b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '==': return a === b;
    case '!=': return a !== b;
  }
  throw new Error(`op ${op}`);
}

/** 呼び出し先の名前（fmt.Println は 'println'） */
export function calleeName(n) {
  const c = n.callee;
  if (c.type === 'MemberExpression') return c.property.name === 'Println' ? 'println' : c.property.name;
  return c.name;
}

export const BUILTINS = new Set(['println', 'spawn', 'newChan', 'send', 'recv', 'readInt']);

/** 実行の環境（出力・入力・チャネル） */
export function world(input = []) {
  return { out: [], input: [...input], nextChan: 1 };
}

/** チャネル（バッファなし）：送る側は、受ける側が受け取るまで待つ */
export const newChan = (w) => ({ id: w.nextChan++, full: false, val: undefined, taken: false });

export class NeedInput extends Error { constructor() { super('入力が足りない'); } }
export class Deadlock extends Error { constructor() { super('fatal error: all goroutines are asleep - deadlock!'); } }
