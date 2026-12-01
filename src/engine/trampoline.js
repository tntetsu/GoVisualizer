/**
 * trampoline.js — 評価器の駆動役（トランポリン）と、enter・exit を分けて記録する Recorder（ADR-005）
 *
 * 評価器の関数（interpreter.js の evaluate など）はジェネレーター関数で、子の評価を `yield 子のジェネレーター` で駆動役に渡す。
 * 駆動役は、ジェネレーターのスタックを JS の配列で持つので、Go の再帰が深くなっても JS のスタックは深くならない
 * （再帰の深さの上限はメモリだけ）。
 *
 * 止まる所（ジェネレーターが文字列を yield する）：
 * - 'tick'  … 文に入った所。Phase 5 のゴルーチンの切り替えの単位。今は何もせずに続ける
 * - 'block' … チャネルで待つ（Phase 5）
 * - 'input' … 入力を待つ（画面のライブ実行。今は入力欄の内容を先に読むので出てこない）
 */
import { Recorder } from 'js-interpreter/core';
import { ReturnSignal, ThrowSignal } from 'js-interpreter/core';
import { SnapshotSharer, shareCallStack } from './snapshot-sharing.js';

export const TICK = 'tick';

/**
 * ジェネレーター gen を最後まで動かして、戻り値を返す。子のジェネレーターが投げた例外は、親のジェネレーターの中へ投げ直す
 * （親の try・catch・finally が普通の関数の呼び出しと同じに働く）。
 * 組み込みの側から利用者の関数を呼び戻す所（fmt が String() を呼ぶ）も、これで入れ子に回す（ADR-005 の決定の 4）
 * @param {Generator} gen
 */
export function drive(gen) {
  const stack = [gen];
  let val, err, hasErr = false;
  for (;;) {
    const top = stack[stack.length - 1];
    let r;
    try {
      if (hasErr) { hasErr = false; r = top.throw(err); err = undefined; }
      else r = top.next(val);
    } catch (e) {
      stack.pop();
      if (!stack.length) throw e;
      hasErr = true; err = e; val = undefined;
      continue;
    }
    if (r.done) {
      stack.pop();
      if (!stack.length) return r.value;
      val = r.value;
      continue;
    }
    val = undefined;
    // 止まる所（'tick' など）：Phase 5 まではそのまま続ける
    if (typeof r.value === 'string') continue;
    stack.push(r.value);
  }
}

/**
 * 共通コアの Recorder の record(node, …, fn) を、enter() と exit() に分けたもの。fn の中身（子の評価）を、
 * ジェネレーターの yield をはさんで書ける。記録する TraceEvent の形・順序は record() と同じ
 * （fn が例外を投げたときと同じく、例外のときは exit を記録せず、curEnv も戻さない）
 *
 * 変わっていない変数の写し・コールスタックは、前のイベントと共有する（snapshot-sharing.js。options.share で切れる）
 */
export class GoRecorder extends Recorder {
  constructor(maxSteps = 0, options = {}) {
    super(maxSteps, options);
    this.sharer = options.share === false ? null : new SnapshotSharer();
  }

  /** イベントの変数の写し・コールスタック・値（exit のとき）を作る */
  #snapshot(env, withValue, rawValue) {
    const prev = this.trace[this.trace.length - 1];
    if (!this.sharer) {
      const seen = new WeakMap();
      const vars = this.snapshotVars(env, seen);
      return { callStack: this.callStack.map(f => ({ ...f })), ...vars, value: withValue ? this.clone(rawValue, seen) : undefined };
    }
    const seen = new Map();
    const vars = this.snapshotVars(env, seen);
    const value = withValue ? this.clone(rawValue, seen) : undefined;
    return { callStack: shareCallStack(this.callStack, prev?.callStack), ...this.sharer.share(seen, vars, prev, value) };
  }

  /** @returns {object} exit() に渡す印 */
  enter(node, env, depth, callDepth) {
    if (this.maxSteps > 0 && this.trace.length >= this.maxSteps) {
      throw new RangeError(`[MaxSteps] 実行が最大ステップ数 ${this.maxSteps.toLocaleString()} を超えたため停止しました`);
    }
    const tok = { node, env, depth, callDepth, prevEnv: this.curEnv, idx: this.trace.length };
    this.curEnv = env;
    const { callStack, env: envSnap, frameEnvs, globalBlockVars } = this.#snapshot(env, false);
    this.trace.push({
      phase: 'enter',
      nodeType: node.type,
      loc: node.loc || { line: 0, column: 0 },
      end: node.end || null,
      depth,
      callDepth,
      callStack,
      env: envSnap, frameEnvs, globalBlockVars,
      ...this.eventExtras(),
      value: undefined,
      matchIdx: -1,
    });
    return tok;
  }

  /** enter() の対の exit を記録する。rawValue（シグナルなら中の値）を記録する */
  exit(tok, rawValue) {
    const { node, env, depth, callDepth } = tok;
    this.curEnv = tok.prevEnv;
    const traceValue = rawValue instanceof ReturnSignal || rawValue instanceof ThrowSignal ? rawValue.value : rawValue;
    const exitIdx = this.trace.length;
    const { callStack, env: envSnap, frameEnvs, globalBlockVars, value } = this.#snapshot(env, true, traceValue);
    this.trace.push({
      phase: 'exit',
      nodeType: node.type,
      loc: node.loc || { line: 0, column: 0 },
      end: node.end || null,
      depth,
      callDepth,
      callStack,
      env: envSnap, frameEnvs, globalBlockVars,
      ...this.eventExtras(),
      value,
      matchIdx: tok.idx,
    });
    this.trace[tok.idx].matchIdx = exitIdx;
  }

  /** 同期の fn を包む形（子を評価しない記録に使う） */
  record(node, env, depth, callDepth, fn) {
    const tok = this.enter(node, env, depth, callDepth);
    const v = fn();
    this.exit(tok, v);
    return v;
  }
}
