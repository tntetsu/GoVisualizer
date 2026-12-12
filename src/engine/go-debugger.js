/**
 * go-debugger.js — GoDebugger
 *
 * 共通コアの TraceDebugger の派生クラス。プログラムを最後まで実行してトレースを作り、ステップ操作
 * （stepIn/Over/Out/Back・humanStep・continue）は TraceDebugger のものを使う。humanStep の停止点は
 * GO_NODE_CATEGORIES で決まる。
 */
import { TraceDebugger, ExecutionError, finalizePartialTrace } from 'js-interpreter/core';
import { parse } from './parse.js';
import { check } from './check.js';
import { execute, createRecorder, createRuntime } from './interpreter.js';
import { GoPanic, GoCompileError, GoSyntaxError, ExitSignal } from './errors.js';

/**
 * Go のノード型の役割（共通コアの NodeCategories）
 * - 宣言・代入・++/--・return の exit、switch の当てはまった case（CaseMatch）、range の各回（LoopBinding）で止まる
 */
export const GO_NODE_CATEGORIES = Object.freeze({
  stopOnExit: ['VariableDeclaration', 'AssignmentExpression', 'UpdateExpression', 'ReturnStatement', 'CaseMatch', 'LoopBinding', 'DeferredCall', 'GoStatement'],
  call:       ['CallExpression'],
  block:      ['BlockStatement'],
  branch:     ['IfStatement'],
  condLoop:   [],
  forLoop:    ['ForStatement'],
  forInit:    ['VariableDeclaration'],
  exprStmt:   ['ExpressionStatement'],
});

/**
 * Go のソースを実行してトレースを作る。
 * @param {string} source
 * @param {{ maxSteps?: number, stdin?: string, shareSnapshots?: boolean }} [options]  shareSnapshots：変わっていない写しを前のイベントと共有する。trackWrites：書き込みを数えて外側のフレームを写さずに済ませる（どちらも既定。false は比べるテストに使う）。
 *   randSeed：種を決めない rand の関数の種（ADR-014。省くと実行ごとに違う種。テストと画面の比べは固定する）
 *   optimize：最適化あり（go run と同じ。既定）。false は最適化を切った本物（Delve で比べるときの作り方）と同じく、スライスの元の配列をスタックに置かない（ADR-011）
 * @returns {{ ast, trace, consoleLogs, exitCode, stdout: number[], stderr: string }}
 * @throws {GoSyntaxError|GoCompileError|ExecutionError}  ExecutionError はパニック（cause が GoPanic、exitCode は 2）
 */
export function runGo(source, { maxSteps = 100_000, stdin = '', shareSnapshots = true, trackWrites = true, optimize = true, randSeed = null } = {}) {
  const ast = parse(source);
  check(ast);
  const recorder = createRecorder(maxSteps, { share: shareSnapshots, trackWrites });
  const rt = createRuntime(recorder, ast, { stdin, optimize, randSeed });
  try {
    execute(ast, rt);
  } catch (e) {
    if (e instanceof ExitSignal) {
      rt.exitCode = e.code & 0xff;
      return { ast, trace: recorder.trace, consoleLogs: recorder.consoleLogs, exitCode: rt.exitCode, stdout: rt.stdout, stderr: rt.stderr };
    }
    let err = e;
    if (e instanceof RangeError && /call stack|too much recursion/i.test(e.message)) {
      err = new GoPanic('stack-overflow', '関数の呼び出しが深くなりすぎました（再帰が止まっていない可能性があります）',
        recorder.trace[recorder.trace.length - 1]?.loc, 'runtime: goroutine stack exceeds 1000000000-byte limit');
    }
    if (err instanceof GoCompileError || err instanceof GoSyntaxError) {
      // 実行の途中で見つかった（bufio の独自の区切り方など）：インタープリター単体が runtime-error にできるよう、途中までを付ける（ADR-012 決定 3）
      err.duringRun = true;
      err.partialTrace = finalizePartialTrace(recorder.trace);
      err.partialConsoleLogs = recorder.consoleLogs;
      err.stdout = rt.stdout;
      err.stderr = rt.stderr;
      throw err;
    }
    const ex = new ExecutionError(err, source, finalizePartialTrace(recorder.trace), ast, recorder.consoleLogs);
    ex.stdout = rt.stdout;
    ex.stderr = rt.stderr;
    ex.exitCode = err instanceof GoPanic ? 2 : 1;
    throw ex;
  }
  return { ast, trace: recorder.trace, consoleLogs: recorder.consoleLogs, exitCode: rt.exitCode, stdout: rt.stdout, stderr: rt.stderr };
}

export class GoDebugger extends TraceDebugger {
  static nodeCategories = GO_NODE_CATEGORIES;

  constructor(source, options = {}) {
    const maxSteps = options.maxSteps ?? 100_000;
    const { ast, trace, consoleLogs, exitCode } = runGo(source, { maxSteps, stdin: options.stdin ?? '', randSeed: options.randSeed ?? null });
    super({ source, trace, ast, consoleLogs, maxSteps });
    this.exitCode = exitCode;
  }
}

export { ExecutionError };
