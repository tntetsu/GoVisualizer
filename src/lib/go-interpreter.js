/**
 * go-interpreter.js — インタープリター単体の配布物（go-interpreter）の入口と表の層（ADR-012）
 *
 *   import { run } from 'https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-0.1.0.js';
 *   const result = run(source);
 *   result.status   // 'ok'・'syntax-error'・'runtime-error'・'step-limit'・'internal-error'
 *   result.output   // 出力の行
 *   result.trace    // 式の評価の単位のイベントの配列
 *
 * ここから export するものだけを約束する（docs/library.md）。export の名前は Python・Java・C/C++ と同じ
 * （run・createDebugger・toJSON・repr・typeName・traceToJSON・VERSION・BUILD）。エンジンの内部（runGo・GoDebugger・値の表現）は
 * 約束しない。画面（src/lang/）は読み込まない（決定 9）。scripts/build-lib.mjs が、共通コアと @lezer/go を中に含めた 1 つの ES モジュールにする。
 */
import { ExecutionError, TraceDebugger, ReturnSignal, BreakSignal, ContinueSignal, ThrowSignal } from 'js-interpreter/core';
import { runGo, GO_NODE_CATEGORIES } from '../engine/go-debugger.js';
import { GoSyntaxError, GoCompileError, GoPanic } from '../engine/errors.js';
import { createEncoder, toJSON, repr, typeName } from './to-json.js';
import { VERSION } from './version.js';

export { toJSON, repr, typeName, VERSION };

/* global __GO_INTERPRETER_BUILD__ */
export const BUILD = Object.freeze(typeof __GO_INTERPRETER_BUILD__ !== 'undefined'
  ? __GO_INTERPRETER_BUILD__
  : { version: VERSION, core: null, coreCommit: null, commit: null, source: true });

const MAX_STEPS_MESSAGE = /^\[MaxSteps\]/;

/** break・continue・return の文の値（評価器の中で使う印）。値として書かない（Java の 0.1.1 と同じ） */
const isSignal = (v) => v instanceof ReturnSignal || v instanceof BreakSignal || v instanceof ContinueSignal || v instanceof ThrowSignal
  || (v !== null && typeof v === 'object' && !('__type__' in v) && !Array.isArray(v) && v.constructor !== Object);

/** ステップ実行の道具（トレースから作る。エラーで止まったトレースでも） */
class LibraryDebugger extends TraceDebugger {
  static nodeCategories = GO_NODE_CATEGORIES;
}

/** 出力のバイト・文字列 → 行の配列（前の言語と同じ形。最後の行が改行で終わっていなくても 1 行） */
function lines(text) {
  if (!text) return [];
  const out = text.split('\n');
  if (out.at(-1) === '') out.pop();
  return out;
}
const outputLines = (bytes) => lines(new TextDecoder().decode(Uint8Array.from(bytes ?? [])));
/** stderr はバイトを 1 文字ずつ持つ文字列（Go の文字列と同じ） */
const stderrLines = (s) => lines(new TextDecoder().decode(Uint8Array.from(s ?? '', c => c.charCodeAt(0))));

/** panic の種類 → error.type（ADR-012 決定 3） */
function panicType(p) {
  switch (p.kind) {
    case 'custom': return 'Panic';
    case 'deadlock': return 'Deadlock';
    case 'fatal': return 'FatalError';
    case 'stack-overflow': return 'StackOverflow';
  }
  return `RuntimeError:${p.kind}`;
}

/** panic の英語：本物が標準エラーに書く 1 行目から panic: を除いたもの（決定 4） */
const panicEnglish = (p) => (p.go ?? '').split('\n')[0].replace(/^panic: /, '');

/** 日本語の本文（エンジンの説明の前置きを除く） */
const jaBody = (m) => m.replace(/^(?:構文エラー|コンパイルエラー|実行時エラー)(?:（[\d?]+行目）)?: /, '');

/** データ競合の候補（エンジンの形 → 約束した形） */
const raceJSON = (r) => ({
  variable: r.name, write: !!r.write, loc: r.loc ?? null, flow: r.flow ?? null,
  prev: r.prev ? { write: !!r.prev.write, loc: r.prev.loc ?? null, flow: r.prev.flow ?? null } : null,
});

/** トレースの中のデータ競合の候補を、見つけたイベントの位置つきで集める（結果の races） */
function collectRaces(trace) {
  const out = [];
  trace.forEach((ev, i) => { for (const r of ev.races ?? []) out.push({ ...raceJSON(r), atIndex: i }); });
  return out;
}

/** イベントの env に出てくる変数の、宣言の型（Java の ADR-017 決定 6 と同じ。env にある名前だけに絞る） */
function typesOf(ev, envs) {
  const frame = ev.callStack.at(-1);
  const table = { ...(ev.callStack[0]?.globalTypes ?? {}), ...(frame?.globalTypes ?? {}), ...(frame?.varTypes ?? {}) };
  const out = {};
  for (const s of envs) for (const k of Object.keys(s)) if (table[k] !== undefined && !(k in out)) out[k] = table[k];
  return out;
}

/**
 * プログラム（1 つのファイル）を最後まで（またはエラーで止まるまで）実行し、トレースを返す。プログラムの誤りでは投げない。
 * @param {string} source package main と func main() のあるプログラム
 * @param {{maxSteps?: number, stdin?: string, lang?: 'en'|'ja'}} [options]
 *   maxSteps：記録するイベントの数の上限（既定 100,000）。stdin：fmt.Scan・bufio が読む文字列。
 *   lang：エラーメッセージの言語（既定 'en'。go build・go run と同じ文面。'ja' は初学者向けの日本語の説明）
 */
export function run(source, { maxSteps = 100_000, stdin = '', lang = 'en' } = {}) {
  if (typeof source !== 'string') throw new TypeError('run(source): source must be a string');
  if (lang !== 'en' && lang !== 'ja') throw new TypeError("run(source, { lang }): lang must be 'en' or 'ja'");
  const result = (status, trace, consoleLogs, error, { stdout = [], stderr = '', exitCode = null } = {}) => ({
    status, source, trace, output: outputLines(stdout), consoleLogs, error, exitCode,
    stderr: stderrLines(stderr), races: collectRaces(trace),
  });
  const err = (type, en, ja, loc) => ({ type, message: lang === 'en' ? en : ja, line: loc?.line ?? null, column: loc?.column ?? null });
  let r;
  try {
    r = runGo(source, { maxSteps, stdin });
  } catch (e) {
    // 構文・型の検査で見つかった誤り。英語は誤りの欄から作る（決定 4）
    if (e instanceof GoSyntaxError || e instanceof GoCompileError) {
      const type = e.unsupported ? 'Unsupported' : e instanceof GoCompileError ? 'CompileError' : 'SyntaxError';
      const error = err(type, e.go ?? jaBody(e.message), jaBody(e.message), e.loc);
      // 実行の途中で見つかった「まだ対応していません」は runtime-error（そこまでのトレースを返す）
      if (e.duringRun && e.unsupported) {
        return result('runtime-error', e.partialTrace ?? [], e.partialConsoleLogs ?? [], error, { stdout: e.stdout, stderr: e.stderr });
      }
      return result('syntax-error', [], [], error);
    }
    if (!(e instanceof ExecutionError)) {
      return result('internal-error', [], [], { type: null, message: String(e?.message ?? e), line: null, column: null });
    }
    const cause = e.cause;
    const trace = e.partialTrace ?? [];
    const logs = e.partialConsoleLogs ?? [];
    const rest = { stdout: e.stdout, stderr: e.stderr };
    if (cause instanceof RangeError && MAX_STEPS_MESSAGE.test(cause.message)) {
      return result('step-limit', trace, logs,
        err(null, `Execution stopped: exceeded the maximum of ${maxSteps.toLocaleString('en-US')} steps`, e.message, null), rest);
    }
    if (!(cause instanceof GoPanic)) {
      return result('internal-error', trace, logs, { type: null, message: e.message, line: null, column: null }, rest);
    }
    const error = err(panicType(cause), panicEnglish(cause), jaBody(cause.message), cause.loc);
    if (error.type === 'Panic') error.value = toJSON(cause.value);
    return result('runtime-error', trace, logs, error, rest);
  }
  return result('ok', r.trace, r.consoleLogs, null, r);
}

/**
 * run() の結果から、ステップ実行の道具を作る（エラーで止まったトレースでも作れる）。
 * getCallStack()・getVariables() は、今のイベントの流れ（動いているゴルーチン）のもの（決定 8）
 * @param {object} result
 */
export function createDebugger(result) {
  if (!result || !Array.isArray(result.trace)) throw new TypeError('createDebugger(result): pass the result of run()');
  return new LibraryDebugger({ source: result.source, trace: result.trace, consoleLogs: result.consoleLogs ?? [] });
}

/**
 * トレース全体を JSON にできる形にする。値は toJSON の形。箱の id はトレースを通して同じ番号（決定 5）
 * @param {object[]} trace
 * @param {{env?: boolean, flows?: boolean}} [options] env：false で各イベントの変数（env）と型（types）を省く。
 *   flows：false で各イベントの流れの写し（flows）を省く（どちらも既定 true）
 */
export function traceToJSON(trace, { env = true, flows = true } = {}) {
  return trace.map((ev) => {
    const hasValue = ev.phase === 'exit' && ev.value !== undefined && !isSignal(ev.value);
    const envs = env ? ev.env ?? [] : [];
    const encode = createEncoder({ globalTypes: ev.callStack[0]?.globalTypes ?? null });
    const frame = (f) => ({ name: f.name, loc: f.loc ?? null, callId: f.callId ?? null, args: (f.args ?? []).map(encode) });
    const out = {
      phase: ev.phase,
      nodeType: ev.nodeType,
      loc: ev.loc,
      end: ev.end ?? null,
      depth: ev.depth,
      callDepth: ev.callDepth,
      callStack: ev.callStack.map(frame),
      matchIdx: ev.matchIdx,
    };
    if (env) {
      out.env = envs.map(s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, encode(v)])));
      out.types = typesOf(ev, envs);
    }
    if (hasValue) out.value = encode(ev.value);
    if (ev.flow != null) out.flow = ev.flow;
    if (flows && ev.flows) {
      out.flows = ev.flows.map(f => ({
        id: f.id, name: f.name, kind: f.kind, state: f.state, wait: f.wait ?? null, createdAt: f.createdAt ?? null,
        loc: f.loc ?? null, callStack: f.callStack ? f.callStack.map(frame) : null,
      }));
    }
    if (ev.comm) out.comm = { flow: ev.comm.flow, step: ev.comm.step };
    if (ev.races) out.races = ev.races.map(raceJSON);
    return out;
  });
}
