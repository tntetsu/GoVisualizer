/**
 * interpreter.js — Go の評価器
 *
 * 共通コア（js-interpreter/core）の Recorder で、各ノードの評価を enter/exit のイベントとして記録する
 * （オムニシェント・デバッグ）。式の型は型の検査（check.js）が付けた node.gtype を使う。値の持ち方は values.js（ADR-002）。
 *
 * - パニック（index out of range・nil の参照・0 での割り算・panic(v)）は GoPanic を投げる。defer は関数の終わり（パニックの
 *   ときも）に逆の順で呼び、recover() はパニックを止める
 * - for の := の変数は回ごとに新しい（Go 1.22 から）。回ごとに新しいスコープを作り、前の回の値を写す
 *
 * 評価器の形はジェネレーター＋トランポリン（ADR-005）。子を評価する関数（evaluate・place・callFunction など）は
 * ジェネレーター関数で、子の評価は `yield evaluate(…)` と書いて駆動役（trampoline.js の drive）に渡す。
 * 普通の関数として呼ぶと、ジェネレーターを作るだけで何も評価しない（必ず yield するか drive に渡す）。
 * 記録は共通コアの Recorder の enter()・exit() で、子を評価する間を yield ではさむ
 */
import { Scope, createCloner, ReturnSignal, BreakSignal, ContinueSignal } from 'js-interpreter/core';
import { drive, TICK, GOSCHED, BLOCK, Scheduler, Handoff } from './trampoline.js';
import { registerEnglish } from './messages-en.js';
import { TrackedMap, noteHeapWrite } from 'js-interpreter/core';
import { GoRecorder } from './flows.js';
import { GoPanic, ExitSignal, GoCompileError, GoUnsupportedError } from './errors.js';
import {
  T, ERROR_STRING, named, structOf, under, isUntyped, isIface, isPointer, isAggregate, isInteger, isFloat, isString, isArray, isStruct, isSlice,
  isMap, isChan, typeString, arrayOf, identical, lookupMember, promotedMethod, chanOf,
} from './types.js';
import {
  resetIds, zeroValue, makeArray, makeStruct, copyValue, assignInPlace, storeElem, makeSlice, makeMap, makeChan, mapGet, mapSet, mapDelete,
  ptrTo, ptrToVar, ptrLoad, ptrStore, box, valuesEqual, wrapInt, intArith, intShift, intNot, norm, decodeRune,
  runeToString, stringRunes, isGoArray, isGoStruct, isGoPtr, isGoIface, isGoSlice, isGoChan, sliceElems,
} from './values.js';
import { growCap, sizeof, roundupsize } from './sizes.js';
import { STACK_BUF_BYTES, MAX_IMPLICIT_STACK } from './escape.js';
import { callPackage, strconvSentinel, cmpCompare, osFile } from './builtins.js';
import { OS_FILE, TIME_TIME } from './packages.js';
import { resetAddrs, formatFloatV } from './fmt.js';
import { RaceDetector } from './race.js';

/**
 * 呼び出しの深さ（フレームの数）の上限。評価器はトランポリンなので JS のスタックではあふれない（ADR-005）。
 * 記録は、変わっていない写しを前のイベントと共有し（共通コアの ADR-018）、書き込みがなければ外側のフレームを写さない
 * （共通コアの TrackingRecorder。JSInterpreter の ADR-019）。それでもトレースはイベントごとにフレームの数の長さの配列を持つので、フレームを積むたびに
 * 深さの長さの配列ができ、メモリは深さの 2 乗で増える（sum(3000) 0.6 秒・86 MB、sum(10000) 5 秒・840 MB）。
 * 無限の再帰が 3,000 段で 1.2 秒・105 MB で止まる。
 * 画面（JSVisualizer の作業ブランチの呼び出しツリー）も、深さだけ再帰せずにたどる（台帳 XR-021。12-04 に直した。それまでは 1,000 段にしていた）。
 * tests/ui-deep-recursion.test.js が、上限の深さで画面が動くことを確かめる
 */
export const MAX_CALL_DEPTH = 3000;

/** break・continue（ラベル付きも） */
class GoBreak extends BreakSignal { constructor(label = null) { super(); this.label = label; } }
class GoContinue extends ContinueSignal { constructor(label = null) { super(); this.label = label; } }
/** fallthrough（switch の次の case の本体へ） */
class Fallthrough {}

/** スナップショット用のクローン：配列の箱の情報（__g）を保つ */
function goCloneHook(val, clone, seen) {
  // チャネル：バッファの値と、待っているゴルーチンの番号（メモリのビューの箱が描く。ADR-009 の 4）。待ちの列そのものは写さない
  if (isGoChan(val)) {
    const c = { __type__: 'GoChan', __g: { ...val.__g }, cap: val.cap, buf: [], closed: val.closed };
    seen.set(val, c);
    for (const x of val.buf) c.buf.push(clone(x));
    c.recvWait = val.recvq.map(w => w.g.id);
    c.sendWait = val.sendq.map(w => w.g.id);
    return c;
  }
  if (Array.isArray(val) && val.__g) {
    const c = [];
    seen.set(val, c);
    for (const x of val) c.push(clone(x));
    c.__g = { ...val.__g };
    return c;
  }
  return undefined;
}
export const cloneValue = createCloner(goCloneHook);

// flowStacks：止まっているゴルーチン・コルーチンのフレームの変数も、各イベントで写す（メモリのビューがゴルーチンごとのスタックを描く。台帳 XR-039）
export function createRecorder(maxSteps = 0, { share = true, trackWrites = true } = {}) {
  return new GoRecorder(maxSteps, { clone: cloneValue, share, trackWrites, flowStacks: true });
}

/** プログラム（Program のノード）を最後まで実行する */
export function execute(ast, rt) {
  const sched = new Scheduler(rt.recorder);
  rt.sched = sched;
  // データ競合の候補（ADR-009 の 3）：見つけたら、次のイベントの races に入れる
  rt.race = new RaceDetector((r) => rt.recorder.noteRace?.(r));
  return sched.run(evaluate(ast, rt.global, rt, 0, 0), { name: 'main', kind: 'main' }, deadlock);
}

/** どのゴルーチンも動けない（本物と同じ文面。待っているゴルーチンの一覧を添える） */
export function deadlock(sched) {
  const lines = sched.waiting.map(g => `goroutine ${g.id} [${g.wait ?? 'select (no cases)'}]:\n${g.kind === 'main' ? 'main.main()' : `main.${g.fname ?? g.name}()`}`);
  const loc = sched.recorder.trace[sched.recorder.trace.length - 1]?.loc;
  const p = new GoPanic('deadlock', 'どのゴルーチンも待ったままで、先へ進めません（デッドロック）', loc,
    `fatal error: all goroutines are asleep - deadlock!\n\n${lines.join('\n\n')}`);
  p.fatal = true;
  return p;
}

/** 複数の戻り値（画面では (1, <nil>) と見せる） */
export const tuple = (values) => ({ __type__: 'GoTuple', values });
const isTuple = (v) => v?.__type__ === 'GoTuple';

/** Go のスコープ。frame：関数のフレーム（varTypes を持つ）、fn：関数の情報（defer の列） */
export class GoScope extends Scope {
  constructor(parent = null, kind = 'block') {
    super(parent, kind);
    this.bindings = new TrackedMap(this);   // 書き込みを数える（共通コアの TrackingRecorder）
    this.frame = parent?.frame ?? null;
    this.fn = parent?.fn ?? null;
  }
}

export function createRuntime(recorder, ast, { stdin = '', optimize = true, randSeed = null } = {}) {
  resetIds();
  resetAddrs();
  const decoder = new TextDecoder('utf-8');
  const errDecoder = new TextDecoder('utf-8');
  const rt = {
    recorder, ast,
    global: new GoScope(null, 'global'),
    functions: new Map(),
    fnValues: new Map(),
    callCount: 0,
    globalTypes: {},
    stdout: [],
    stderr: '',
    stdin: { text: stdin, pos: 0 },
    exitCode: 0,
    // 最適化あり（go run と同じ）。false は、最適化を切った本物（Delve で比べるときの -gcflags='all=-N -l'）と同じく、
    // スライスの元の配列をスタックに置かない（ADR-011 の論点 4）
    optimize,
    // 種を決めない rand の関数の種（ADR-014。渡されなければ実行ごとに違う種）
    randSeed: randSeed === null ? BigInt(Math.floor(Math.random() * 2 ** 53)) : BigInt(randSeed),
    /** スタックの入れ物を使った append の場所（main の 1 回の呼び出しで 1 回だけ。ADR-011） */
    stackBufUsed: new Set(),
    /** Go の文字列（バイトの列）を出力する */
    write(s) {
      const bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      for (const b of bytes) rt.stdout.push(b);
      const text = decoder.decode(bytes, { stream: true });
      if (text) recorder.write(text);
    },
    /**
     * Go の文字列（バイトの列）を標準エラー出力に書く（log・fmt.Fprint*(os.Stderr)・組み込みの print・println）。
     * コンソールには、標準出力と同じ並びに、エラーの行として出す（ADR-016 の 4）
     */
    writeErr(s) {
      rt.stderr += s;
      const text = errDecoder.decode(Uint8Array.from(s, c => c.charCodeAt(0)), { stream: true });
      if (text) recorder.write(text, 'error');
    },
  };
  return rt;
}

// ── パニック ───────────────────────────────────────────────────────────────────

/**
 * 本物のランタイムのエラー（runtime.Error）。recover で取り出せる値になる。動的な型は本物と同じく、添字の範囲の外は
 * runtime.boundsError、ほかは runtime.errorString（%T・Delve での見え方をそろえる）
 * @param {object} [raw] runtime.boundsError の中身 { x, y }
 */
function runtimePanic(kind, ja, en, loc, raw = null) {
  // nil の map への書き込み・make(chan T, 負の数)・閉じたチャネルの誤りは、本物は runtime error: を付けない（plainError）
  const text = kind === 'nil-map' || kind === 'chan' || en.startsWith('makechan:') ? en : `runtime error: ${en}`;
  const p = new GoPanic(kind, ja, loc, `panic: ${text}${kind === 'nil' ? '\n[signal SIGSEGV: segmentation violation]' : ''}`);
  p.value = raw
    ? box({ __type__: 'GoError', msg: text, raw: { x: raw.x, y: raw.y, signed: true, code: 0 } }, BOUNDS_ERROR)
    : box({ __type__: 'GoError', msg: text, raw: en }, RUNTIME_ERROR);
  return p;
}
const RUNTIME_ERROR = named('runtime.errorString', T.string);
RUNTIME_ERROR.builtinError = true;
const BOUNDS_ERROR = named('runtime.boundsError', structOf([{ name: 'x', type: T.int64 }, { name: 'y', type: T.int }, { name: 'signed', type: T.bool }, { name: 'code', type: T.uint8 }]));
BOUNDS_ERROR.builtinError = true;

const indexPanic = (i, len, loc) => runtimePanic('index', `添字 ${i} は範囲の外です（長さは ${len} なので、使える添字は 0〜${len - 1} です）`,
  `index out of range [${i}] with length ${len}`, loc, { x: i, y: len });
const nilPanic = (loc, what = 'nil のポインタの指す先を読もうとしました') => runtimePanic('nil', `${what}（ポインタが nil です）`,
  'invalid memory address or nil pointer dereference', loc);

// ── 変数 ───────────────────────────────────────────────────────────────────────

function scopeOf(name, env) {
  for (let e = env; e; e = e.parent) if (e.bindings.has(name)) return e;
  return null;
}

/** 変数を作る（型を記録する。画面のコールスタックが int x と見せる） */
function declareVar(env, name, type, value, rt) {
  if (name === '_') return;
  env.define(name, value);
  const tn = typeString(type);
  if (env.frame) env.frame.varTypes[name] = tn;
  else rt.globalTypes[name] = tn;
}

/** 値を型 to の場所に入れる形にする（インターフェースへは動的な型と組にする。配列・構造体は写す） */
function conv(v, from, to) {
  if (to && isIface(to) && from && !isIface(from) && !isUntyped(from)) return box(v, from);
  return copyValue(v);
}

// ── 評価 ───────────────────────────────────────────────────────────────────────

/** 文に入った所（ゴルーチンを切り替えられる所。ADR-005 の 'tick'）。ブロックは中の文で止まるので入れない */
const TICK_TYPES = new Set(['ExpressionStatement', 'VariableDeclaration', 'IfStatement', 'ForStatement', 'ForOfStatement', 'SwitchStatement',
  'LabeledStatement', 'BreakStatement', 'ContinueStatement', 'FallthroughStatement', 'ReturnStatement', 'DeferStatement', 'GoStatement', 'EmptyStatement',
  'SendStatement', 'SelectStatement']);

/**
 * ノードを評価して記録する。os.Exit は ExitSignal を投げるが、各ノードの記録は閉じてから投げ直す
 * （トレースの enter/exit の対がそろうように）
 * @param {boolean} [boxIt] 式の値として使う（インターフェースに入れる印があれば入れる。value() を使う）
 */
export function* evaluate(node, env, rt, depth = 0, callDepth = 0, boxIt = false) {
  if (!node) return undefined;
  const rec = rt.recorder;
  const tok = rec.enter(node, env, depth, callDepth);
  if (TICK_TYPES.has(node.type)) yield TICK;
  let v, exit = null;
  try {
    v = yield* _eval(node, env, rt, depth, callDepth);
  } catch (e) {
    if (!(e instanceof ExitSignal)) throw e;
    exit = e;
    v = undefined;
  }
  rec.exit(tok, v);
  if (exit) throw exit;
  if (boxIt && node.box && !isGoIface(v)) return box(v, node.gtype);
  return v;
}

const isSignal = (r) => r instanceof ReturnSignal || r instanceof BreakSignal || r instanceof ContinueSignal || r instanceof Fallthrough;

/** 式の値（インターフェースに入れる印があれば入れる） */
const value = (node, env, rt, d, cd) => evaluate(node, env, rt, d, cd, true);

function* _eval(node, env, rt, depth, callDepth) {
  const d = depth + 1;
  const ev = (n, e = env) => evaluate(n, e, rt, d, callDepth);
  const val = (n, e = env) => value(n, e, rt, d, callDepth);

  // 定数（検査で値が決まった式）
  if (node.constValue !== undefined && node.type !== 'CallExpression' || (node.type === 'CallExpression' && node.constValue !== undefined && node.callKind !== 'value')) {
    if (node.constValue !== undefined) return node.constValue;
  }

  switch (node.type) {
    case 'Program': return yield runProgram(node, env, rt, d, callDepth);

    case 'BlockStatement': {
      const benv = node.functionBody ? env : new GoScope(env, 'block');
      for (const s of node.body) {
        const r = yield ev(s, benv);
        if (isSignal(r)) return r;
      }
      return undefined;
    }
    case 'EmptyStatement': case 'ConstDeclaration': case 'TypeDeclaration': case 'FunctionDeclaration': return undefined;
    case 'ExpressionStatement': return yield ev(node.expression);

    case 'VariableDeclaration': return yield varDecl(node, env, rt, d, callDepth);

    case 'IfStatement': {
      const ienv = node.init ? new GoScope(env, 'block') : env;
      if (node.init) yield ev(node.init, ienv);
      if (yield val(node.test, ienv)) return yield ev(node.consequent, ienv);
      return node.alternate ? yield ev(node.alternate, ienv) : undefined;
    }

    case 'ForStatement': return yield forStmt(node, env, rt, d, callDepth);
    case 'ForOfStatement': return yield rangeStmt(node, env, rt, d, callDepth);
    case 'SwitchStatement': return yield switchStmt(node, env, rt, d, callDepth);
    case 'SelectStatement': return yield selectStmt(node, env, rt, d, callDepth);
    case 'LabeledStatement':
      if (node.body) node.body.labelName = node.label;
      return yield ev(node.body);

    case 'BreakStatement': return new GoBreak(node.label);
    case 'ContinueStatement': return new GoContinue(node.label);
    case 'FallthroughStatement': return new Fallthrough();

    case 'ReturnStatement': {
      const fn = env.fn;
      const rtypes = fn.sig.results.map(r => r.type);
      if (node.namedReturn) return new ReturnSignal(resultOf(fn, rtypes, scopeResults(env, fn)));
      if (!node.arguments.length) return new ReturnSignal(undefined);
      let vals;
      if (node.tuple) {
        const t = yield val(node.arguments[0]);
        vals = t.values.map((v, i) => conv(v, node.arguments[0].gtype.types[i], rtypes[i]));
      } else {
        vals = [];
        for (let i = 0; i < node.arguments.length; i++) vals.push(conv(yield val(node.arguments[i]), node.arguments[i].gtype, rtypes[i]));
      }
      // 名前の付いた戻り値には、返す値を入れる（defer が書き換えられる）
      if (fn.resultVars?.some(Boolean)) {
        fn.resultVars.forEach((r, i) => { if (r && r.name !== '_') { const s = scopeOf(r.name, env); if (s) setVar(s, r.name, vals[i]); } });
      }
      return new ReturnSignal(vals.length === 1 ? vals[0] : tuple(vals));
    }

    case 'DeferStatement': {
      const call = node.call;
      const prepared = yield prepareCall(call, env, rt, d, callDepth);
      env.fn.defers.push({ prepared, node: call });
      return undefined;
    }

    case 'GoStatement': {
      // 関数の値と引数は、今のゴルーチンで評価する（本物と同じ）。呼び出しは新しいゴルーチンで（ADR-009）
      const call = node.call;
      const prepared = yield prepareCall(call, env, rt, d, callDepth);
      const g = rt.sched.spawn(invoke(prepared, null, rt, 1, 0), { name: goName(prepared, call), kind: 'goroutine', createdAt: node.loc });
      rt.race?.fork(rt.sched.cur, g);
      return undefined;
    }

    case 'SendStatement': {
      // 送信 ch <- v：チャネル、値の順に評価してから送る（本物と同じ）
      const ch = yield val(node.channel);
      const v = conv(yield val(node.value), node.value.gtype, node.elemType);
      yield chanSend(ch, v, rt, node.loc);
      return undefined;
    }

    // ── 式 ──
    case 'Literal': return node.constValue;
    case 'Identifier': {
      const ref = node.ref;
      if (ref?.kind === 'func') return fnValue(ref.decl, rt);
      if (ref?.kind === 'nil') return null;
      if (node.constValue !== undefined) return node.constValue;
      const s = scopeOf(node.name, env);
      if (!s) throw new GoCompileError(`${node.name} が見つかりません`, node.loc, `undefined: ${node.name}`);
      if (rt.race?.on) rt.race.access(rt.sched.cur, s, node.name, false, node.loc, node.name);
      return s.bindings.get(node.name);
    }

    case 'BinaryExpression': {
      const a = yield val(node.left);
      return binary(node, a, yield val(node.right), node.loc);
    }
    case 'LogicalExpression': {
      const a = yield val(node.left);
      if (node.operator === '&&' ? !a : a) return a;
      return yield val(node.right);
    }
    case 'UnaryExpression': return yield unary(node, env, rt, d, callDepth);

    case 'AssignmentExpression': return yield assign(node, env, rt, d, callDepth);
    case 'UpdateExpression': {
      const p = yield place(node.argument, env, rt, d, callDepth);
      const t = node.argument.gtype;
      const old = p.get();
      const nv = isFloat(t) ? floatResult(old + (node.operator === '++' ? 1 : -1), t) : intArith(node.operator === '++' ? '+' : '-', old, 1, t);
      p.set(nv);
      return nv;
    }

    case 'MemberExpression': {
      if (node.genericValue) return fnValue(node.genericValue.ref.decl, rt);   // f := Max[int]（台帳 XR-055）
      if (node.pkgVar) return pkgVarValue(node.pkgVar, rt);
      if (node.pkgFuncValue) return pkgFuncValue(node.pkgFuncValue, rt);
      if (node.pkgMember) return node.constValue;
      if (node.methodValue) return yield methodValue(node, env, rt, d, callDepth);
      if (node.methodExpr) return methodExprValue(node.methodExpr);
      const p = yield place(node, env, rt, d, callDepth);
      if (node.commaOk) return tuple([p.get(), p.has()]);   // v, ok := m[k]
      return p.get();
    }

    case 'SliceExpression': return yield sliceExpr(node, env, rt, d, callDepth);
    case 'CompositeLiteral': return yield composite(node, node.litType, env, rt, d, callDepth);
    case 'FunctionExpression': return closure(node, env, rt);
    case 'TypeAssertion': {
      const v = yield val(node.expression);
      return typeAssert(v, node, node.commaOk);
    }

    case 'CallExpression': return yield call(node, env, rt, d, callDepth);
  }
  throw new GoCompileError(`まだ対応していない構文です（${node.type}）`, node.loc, `unsupported ${node.type}`);
}

// ── 宣言・代入 ─────────────────────────────────────────────────────────────────

function* varDecl(node, env, rt, d, cd) {
  const ids = node.declarations.map(x => x.id);
  let vals;
  if (node.tupleInit) {
    const r = yield value(node.tupleInit, env, rt, d, cd);
    const types = node.tupleInit.gtype?.kind === 'tuple' ? node.tupleInit.gtype.types : [node.tupleInit.gtype, T.bool];
    vals = r.values.map((v, i) => conv(v, types[i], ids[i].gtype));
  } else if (node.values.length) {
    vals = [];
    for (let i = 0; i < node.values.length; i++) vals.push(conv(yield value(node.values[i], env, rt, d, cd), node.values[i].gtype, ids[i].gtype));
  } else {
    vals = ids.map(id => zeroValue(id.gtype));
  }
  // 値を全部計算してから変数を作る（x := x + 1 の右の x は外の x）
  ids.forEach((id, i) => {
    if (id.name === '_') return;
    if (node.redeclared?.includes(id.name)) { setVar(scopeOf(id.name, env), id.name, vals[i]); return; }
    declareVar(env, id.name, id.gtype, vals[i], rt);
  });
  return undefined;
}

function setVar(scope, name, v) {
  const cur = scope.bindings.get(name);
  if (isGoArray(cur) || isGoStruct(cur)) assignInPlace(cur, v);
  else scope.bindings.set(name, v);
}

/**
 * 値を入れる場所（読む・書く）。中の式（添字・ポインタ）は評価して記録する
 * @returns {{ get(): any, set(v): void, ptr?(): object }}
 */
function* place(node, env, rt, d, cd) {
  const val = (n) => value(n, env, rt, d, cd);
  switch (node.type) {
    case 'Identifier': {
      if (node.name === '_') return { get: () => undefined, set: () => {} };
      const s = scopeOf(node.name, env);
      if (!s) throw new GoCompileError(`${node.name} が見つかりません`, node.loc, `undefined: ${node.name}`);
      const race = rt.race?.on ? (w) => rt.race.access(rt.sched.cur, s, node.name, w, node.loc, node.name) : null;
      return {
        get: () => { race?.(false); return s.bindings.get(node.name); },
        set: (v) => { race?.(true); setVar(s, node.name, v); },
        ptr: () => { const cur = s.bindings.get(node.name); return isGoArray(cur) || isGoStruct(cur) ? ptrTo(cur) : ptrToVar(s, node.name); },
      };
    }
    case 'UnaryExpression': {
      // *p
      const p = yield val(node.argument);
      if (p === null) throw nilPanic(node.loc);
      const race = rt.race?.on && p.key !== null ? (w) => rt.race.access(rt.sched.cur, p.scope ?? p.target, p.scope ? p.name : p.key, w, node.loc, `*${node.argument.name ?? 'p'}`) : null;
      return { get: () => { race?.(false); return ptrLoad(p); }, set: (v) => { race?.(true); ptrStore(p, v); }, ptr: () => p };
    }
    case 'MemberExpression': {
      if (node.computed) return yield indexPlace(node, env, rt, d, cd);
      // フィールド（埋め込みの中・ポインタの先も）
      const path = node.fieldPath;
      let holder;
      if (isPointer(node.object.gtype)) {
        holder = yield val(node.object);
      } else if (isAggregate(node.object.gtype) && ['Identifier', 'MemberExpression', 'UnaryExpression'].includes(node.object.type) && !(node.object.type === 'MemberExpression' && node.object.computed && node.object.indexKind === 'map')) {
        holder = (yield place(node.object, env, rt, d, cd)).get();
      } else {
        holder = yield val(node.object);
      }
      for (let i = 0; i < path.length - 1; i++) {
        if (isGoPtr(holder)) holder = ptrLoad(holder);
        else if (holder === null) throw nilPanic(node.loc);
        holder = holder.fields[path[i]];
      }
      if (holder === null) throw nilPanic(node.loc);
      if (isGoPtr(holder)) holder = ptrLoad(holder);
      const box0 = holder;
      const key = path[path.length - 1];
      const race = rt.race?.on ? (w) => rt.race.access(rt.sched.cur, box0, key, w, node.loc, key) : null;
      return {
        get: () => { race?.(false); return box0.fields[key]; },
        set: (v) => { race?.(true); const cur = box0.fields[key]; if (isGoArray(cur) || isGoStruct(cur)) assignInPlace(cur, v); else { noteHeapWrite(); box0.fields[key] = v; } },
        ptr: () => { const cur = box0.fields[key]; return isGoArray(cur) || isGoStruct(cur) ? ptrTo(cur) : ptrTo(box0, key); },
      };
    }
  }
  // 値（関数の戻り値など）：読むだけ
  const v = yield val(node);
  return { get: () => v, set: () => {}, ptr: () => ptrTo(v) };
}

function* indexPlace(node, env, rt, d, cd) {
  const val = (n) => value(n, env, rt, d, cd);
  const kind = node.indexKind;
  if (kind === 'map') {
    const m = yield val(node.object);
    const k = yield val(node.property);
    const et = under(node.object.gtype).elem;
    return {
      get: () => { const v = mapGet(m, k); return v === undefined ? zeroValue(et) : v; },
      set: (v) => {
        if (m === null) throw runtimePanic('nil-map', 'nil の map（make で作っていない map）に書き込もうとしました', 'assignment to entry in nil map', node.loc);
        mapSet(m, k, v);
      },
      has: () => mapGet(m, k) !== undefined,
    };
  }
  if (kind === 'string') {
    const s = yield val(node.object);
    const i = Number(yield val(node.property));
    if (i < 0 || i >= s.length) throw indexPanic(i, s.length, node.loc);
    return { get: () => s.charCodeAt(i), set: () => {} };
  }
  let arr, offset = 0, len;
  if (kind === 'array') {
    if (node.derefArray) {
      const p = yield val(node.object);
      if (p === null) throw nilPanic(node.loc);
      arr = ptrLoad(p);
    } else if (['Identifier', 'MemberExpression', 'UnaryExpression'].includes(node.object.type)) {
      arr = (yield place(node.object, env, rt, d, cd)).get();
    } else arr = yield val(node.object);
    len = arr.length;
  } else {
    const s = yield val(node.object);
    if (s === null) { arr = []; len = 0; }
    else { arr = s.array; offset = s.offset; len = s.len; }
  }
  const i = yield val(node.property);
  if (i < 0 || i >= len) throw indexPanic(i, len, node.loc);
  const k = offset + Number(i);
  const race = rt.race?.on ? (w) => rt.race.access(rt.sched.cur, arr, k, w, node.loc, `${node.object.name ?? ''}[${i}]`) : null;
  return {
    get: () => { race?.(false); return arr[k]; },
    set: (v) => { race?.(true); const cur = arr[k]; if (isGoArray(cur) || isGoStruct(cur)) assignInPlace(cur, v); else { noteHeapWrite(); arr[k] = v; } },
    ptr: () => { const cur = arr[k]; return isGoArray(cur) || isGoStruct(cur) ? ptrTo(cur) : ptrTo(arr, k); },
  };
}

function* assign(node, env, rt, d, cd) {
  if (node.targets) {
    // a, b = b, a：左の場所を先に決め、右を全部計算してから、左から順に入れる
    const places = [];
    for (const t of node.targets) places.push(t.type === 'Identifier' && t.name === '_' ? null : yield place(t, env, rt, d, cd));
    let vals;
    if (node.tuple) {
      const r = yield value(node.values[0], env, rt, d, cd);
      const types = node.values[0].gtype?.kind === 'tuple' ? node.values[0].gtype.types : [node.values[0].gtype, T.bool];
      vals = r.values.map((v, i) => conv(v, types[i], node.targets[i].gtype));
    } else {
      vals = [];
      for (let i = 0; i < node.values.length; i++) vals.push(conv(yield value(node.values[i], env, rt, d, cd), node.values[i].gtype, node.targets[i].gtype));
    }
    places.forEach((p, i) => p?.set(vals[i]));
    return undefined;
  }
  const lt = node.left.gtype;
  if (node.left.type === 'Identifier' && node.left.name === '_') {
    yield value(node.right, env, rt, d, cd);
    return undefined;
  }
  const p = yield place(node.left, env, rt, d, cd);
  if (node.operator === '=') {
    const v = conv(yield value(node.right, env, rt, d, cd), node.right.gtype, lt);
    p.set(v);
    return v;
  }
  const old = p.get();
  const r = yield value(node.right, env, rt, d, cd);
  const v = binaryOp(node.operator.slice(0, -1), old, r, node.opType ?? lt, node.loc);
  p.set(v);
  return v;
}

// ── 演算子 ─────────────────────────────────────────────────────────────────────

function floatResult(x, t) {
  return under(t).bits === 32 ? Math.fround(x) : x;
}

function binary(node, a, b, loc) {
  const op = node.operator;
  if (['==', '!=', '<', '>', '<=', '>='].includes(op)) return compare(op, a, b, node.cmpType ?? node.left.gtype);
  return binaryOp(op, a, b, node.gtype, loc);
}

function compare(op, a, b, t) {
  if (op === '==') return valuesEqual(a, b);
  if (op === '!=') return !valuesEqual(a, b);
  switch (op) {
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
  }
  return false;
}

/** 2 項演算（比べる演算子以外） */
function binaryOp(op, a, b, t, loc) {
  if (isString(t)) return a + b;
  if (isFloat(t)) {
    switch (op) {
      case '+': return floatResult(a + b, t);
      case '-': return floatResult(a - b, t);
      case '*': return floatResult(a * b, t);
      case '/': return floatResult(a / b, t);
    }
  }
  if (op === '<<' || op === '>>') {
    if (b < 0) throw runtimePanic('other', 'シフトの幅が負の数です', 'negative shift amount', loc);
    return intShift(op, a, b, t);
  }
  if ((op === '/' || op === '%') && (b === 0 || b === 0n)) {
    throw runtimePanic('div-zero', '整数を 0 で割りました', 'integer divide by zero', loc);
  }
  return intArith(op, a, b, t);
}

function* unary(node, env, rt, d, cd) {
  const op = node.operator;
  if (op === '&') {
    if (node.heapLiteral) {
      // &T{…}：ヒープに作る箱（メモリのビューでヒープの側に描く）
      const v = yield evaluate(node.argument, env, rt, d, cd);
      if (isGoArray(v) || isGoStruct(v)) { v.__g.heap = true; return ptrTo(v); }
      // &[]int{…}・&map[K]V{…}：スライス・マップの値を入れる箱（new と同じ形）
      const cell = makeArray(arrayOf(node.argument.litType, 1), [v]);
      cell.__g.cell = true;
      return ptrTo(cell, 0);
    }
    return (yield place(node.argument, env, rt, d, cd)).ptr();
  }
  if (op === '*') return (yield place(node, env, rt, d, cd)).get();
  const sr = op === '<-' && rt.sched.cur.selRecv;
  if (sr?.node === node) {
    // select で選んだ受信の case：チャネルはもう評価して受け取ってある
    rt.sched.cur.selRecv = null;
    return node.commaOk ? tuple([sr.r.value, sr.r.ok]) : sr.r.value;
  }
  const v = yield value(node.argument, env, rt, d, cd);
  if (op === '<-') {
    const r = yield chanRecv(v, rt);
    return node.commaOk ? tuple([r.value, r.ok]) : r.value;
  }
  const t = node.gtype;
  switch (op) {
    case '!': return !v;
    case '+': return v;
    case '-': return isFloat(t) ? floatResult(-v, t) : wrapInt(typeof v === 'bigint' ? -v : -v, t);
    case '^': return intNot(v, t);
  }
  throw new GoCompileError(`まだ対応していない演算子です（${op}）`, node.loc, `unsupported operator ${op}`);
}

// ── チャネル（ADR-009 の 1） ──────────────────────────────────────────────────────

/** 今のゴルーチンを待たせる（待ちの理由は本物の goroutine の一覧の [chan send] など）。相手が来たら渡された値を返す */
function* park(rt, reason, queue, item) {
  const g = rt.sched.cur;
  g.wait = reason;
  if (queue) { queue.push({ g, ...item }); noteHeapWrite(); }   // 待ちの列はチャネルの写しに入る
  return yield BLOCK;
}

/**
 * 待ちの列の先頭を取り出す。select で待っている相手なら、ほかの case の列からも外す（本物の selectgo の後片付け。
 * 1 つの select が起こされるのは 1 回だけ）
 */
function dequeue(q) {
  const w = q.shift();
  if (w.sel) for (const e of w.sel.entries) if (e !== w) { const i = e.q.indexOf(e); if (i >= 0) e.q.splice(i, 1); }
  noteHeapWrite();
  return w;
}

/**
 * 送信 ch <- v。待っている受け手がいれば値を直接渡し、受け手を次に動く席へ（自分は続ける）。
 * バッファに空きがあれば入れる。どちらもなければ、受け手が来るまで待つ。nil のチャネルにはずっと待つ
 */
/** 送信の印：どの流れが、どの時点（トレースの位置）で送ったか（受信の次のイベントの comm。台帳 XR-027） */
const sendStamp = (rt) => ({ flow: rt.sched.cur.id, step: rt.recorder.trace.length - 1 });

function* chanSend(ch, v, rt, loc) {
  if (ch === null) { yield park(rt, 'chan send (nil chan)'); return; }
  const g = rt.sched.cur;
  const from = sendStamp(rt);
  // 本物の -race は、送信をチャネルの読み込み、close を書き込みとして数える（runtime/chan.go の racereadpc・racewritepc）
  rt.race?.access(g, ch, 'chan', false, loc, 'chan');
  if (ch.closed) throw closedPanic('send', loc);
  rt.race?.release(g, ch);
  if (ch.recvq.length) { const w = dequeue(ch.recvq); rt.sched.ready(w.g, { idx: w.idx, value: v, ok: true, from }); rt.race?.acquire(g, ch, 'r'); return; }
  // バッファ・閉じた印もチャネルの写しに入るので、書き換えたら知らせる（止まっているゴルーチンのスタックの写しを使い回さない。台帳 XR-039）
  if (ch.buf.length < ch.cap) { noteHeapWrite(); ch.buf.push(v); ch.bufFrom.push(from); return; }
  // 待っている間に閉じられたら、送り手の側でパニック
  const r = yield park(rt, 'chan send', ch.sendq, { value: v, from });
  rt.race?.acquire(g, ch, r?.closed ? 's' : 'r');
  if (r?.closed) throw closedPanic('send', loc);
}

/** チャネルの要素の型 */
const chanElem = (ch) => under(ch.__g.type).elem;

/** 閉じたチャネルの誤り（本物は runtime error: を付けない plainError） */
function closedPanic(what, loc) {
  const [ja, en] = {
    send: ['閉じたチャネルに送ろうとしました', 'send on closed channel'],
    close: ['もう閉じたチャネルを、もう一度閉じようとしました', 'close of closed channel'],
    nil: ['nil のチャネルを閉じようとしました', 'close of nil channel'],
  }[what];
  return runtimePanic('chan', ja, en, loc);
}

/**
 * close(ch)。待っている受け手（ゼロ値と false を受け取る）と送り手（パニックする）を、全員動ける状態にする。
 * 本物の closechan は、受け手・送り手の順に積んでから後ろから起こす（最後に積んだものが先に次に動く席へ入る）
 */
function chanClose(ch, rt, loc) {
  if (ch === null) throw closedPanic('nil', loc);
  if (ch.closed) throw closedPanic('close', loc);
  rt.race?.access(rt.sched.cur, ch, 'chan', true, loc, 'chan');
  rt.race?.release(rt.sched.cur, ch);
  noteHeapWrite();
  ch.closed = true;
  const zero = zeroValue(chanElem(ch));
  const woken = [];
  while (ch.recvq.length) { const r = dequeue(ch.recvq); woken.push([r.g, { idx: r.idx, value: copyValue(zero), ok: false }]); }
  while (ch.sendq.length) { const w = dequeue(ch.sendq); woken.push([w.g, { idx: w.idx, closed: true }]); }
  for (let i = woken.length - 1; i >= 0; i--) rt.sched.ready(woken[i][0], woken[i][1]);
}

/**
 * 受信 <-ch（{ value, ok } を返す）。待っている送り手がいれば、バッファのないチャネルなら直接受け取り、
 * バッファのあるチャネルなら先頭を受け取って送り手の値を後ろに入れる（どちらも送り手を次に動く席へ）。
 * バッファに値があれば取り出す。閉じていればゼロ値と false。どれでもなければ、送り手が来るまで待つ
 */
function* chanRecv(ch, rt) {
  if (ch === null) { yield park(rt, 'chan receive (nil chan)'); return undefined; }
  const g = rt.sched.cur;
  rt.race?.release(g, ch, 'r');
  const r = yield chanRecvRaw(ch, rt);
  rt.race?.acquire(g, ch);
  if (r?.from) rt.recorder.noteComm?.(r.from);
  return r;
}

function* chanRecvRaw(ch, rt) {
  if (ch.sendq.length) {
    const s = dequeue(ch.sendq);
    let value = s.value, from = s.from;
    if (ch.cap > 0) { noteHeapWrite(); value = ch.buf.shift(); from = ch.bufFrom.shift(); ch.buf.push(s.value); ch.bufFrom.push(s.from); }
    rt.sched.ready(s.g, { idx: s.idx });
    return { value, ok: true, from };
  }
  if (ch.buf.length) { noteHeapWrite(); return { value: ch.buf.shift(), ok: true, from: ch.bufFrom.shift() }; }
  if (ch.closed) return { value: zeroValue(chanElem(ch)), ok: false };
  return yield park(rt, 'chan receive', ch.recvq, {});
}

// ── time（ADR-009 の 2。仮の時計） ───────────────────────────────────────────────

/**
 * time.Sleep(d)：仮の時計で d ナノ秒後に起きるタイマーを置いて待つ（d が 0 以下なら待たない。本物と同じ）。
 * time.After(d)：d ナノ秒後に、そのときの時刻（time.Time）を 1 つ送るチャネル（受け手が待っていれば直接渡す）
 */
function* timeCall(p, rt) {
  const d = Number(p.args[0]);
  if (p.name === 'time.Sleep') {
    if (d <= 0) return undefined;
    const g = rt.sched.cur;
    rt.sched.addTimer(d, () => rt.sched.ready(g));
    yield park(rt, 'sleep');
    return undefined;
  }
  const ch = makeChan(chanOf(TIME_TIME, 'recv'), 1);
  rt.sched.addTimer(Math.max(d, 0), () => {
    const t = makeStruct(TIME_TIME);
    t.fields.wall = 1n << 63n;   // 本物の hasMonotonic の印（ゼロ値と区別する。IsZero が false）
    t.fields.ext = rt.sched.now;
    if (ch.recvq.length) { const w = dequeue(ch.recvq); rt.sched.ready(w.g, { idx: w.idx, value: t, ok: true }); }
    else { noteHeapWrite(); ch.buf.push(t); ch.bufFrom.push(null); }
  });
  return ch;
}

// ── select（ADR-009 の 2） ────────────────────────────────────────────────────

/** select の乱数（準備のできた case が 2 つ以上のとき。本物は毎回違う乱数。エンジンは決まった種で、同じプログラムはいつも同じトレース） */
function selectRand(rt, n) {
  let x = rt.selectSeed ?? 0x9e3779b9;
  x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
  rt.selectSeed = x;
  return x % n;
}

/** case の操作がいま進めるか（nil のチャネルは進めない。閉じたチャネルは、送信（パニック）も受信も進める） */
function caseReady(c) {
  const ch = c.ch;
  if (ch === null || c.default) return false;
  if (c.send) return ch.closed || ch.recvq.length > 0 || ch.buf.length < ch.cap;
  return ch.sendq.length > 0 || ch.buf.length > 0 || ch.closed;
}

/**
 * select 文。チャネルと送る値を書いた順に評価し、進める case から選ぶ（2 つ以上なら決まった種の乱数で）。
 * どれも進めなければ default、default もなければ全部の case の列に並んで待つ（最初に来た相手の case を行う）
 */
function* selectStmt(node, env, rt, d, cd) {
  const cases = [];
  for (const c of node.cases) {
    if (c.default) { cases.push({ default: true }); continue; }
    if (c.send) {
      const ch = yield value(c.send.channel, env, rt, d, cd);
      const v = conv(yield value(c.send.value, env, rt, d, cd), c.send.value.gtype, c.send.elemType);
      cases.push({ send: true, ch, v });
    } else cases.push({ ch: yield value(c.recvExpr.argument, env, rt, d, cd) });
  }
  const ready = cases.map((c, i) => (caseReady(c) ? i : -1)).filter(i => i >= 0);
  let idx, recv;
  if (ready.length) {
    idx = ready.length > 1 ? ready[selectRand(rt, ready.length)] : ready[0];
    const c = cases[idx];
    if (c.send) yield chanSend(c.ch, c.v, rt, node.cases[idx].send.loc);
    else recv = yield chanRecv(c.ch, rt);
  } else if ((idx = cases.findIndex(c => c.default)) < 0) {
    const g = rt.sched.cur;
    if (!cases.length) { yield park(rt, 'select (no cases)'); return undefined; }
    const sel = { entries: [] };
    cases.forEach((c, i) => {
      if (c.ch === null) return;
      const q = c.send ? c.ch.sendq : c.ch.recvq;
      const e = { g, sel, idx: i, q, ...(c.send ? { value: c.v, from: sendStamp(rt) } : {}) };
      q.push(e);
      sel.entries.push(e);
    });
    noteHeapWrite();
    for (const c of cases) rt.race?.release(g, c.ch, c.send ? 's' : 'r');
    g.wait = 'select';
    const r = yield BLOCK;
    idx = r.idx;
    rt.race?.acquire(g, cases[idx].ch, cases[idx].send ? 'r' : 's');
    if (cases[idx].send) { if (r.closed) throw closedPanic('send', node.cases[idx].send.loc); }
    else {
      recv = { value: r.value, ok: r.ok };
      if (r.from) rt.recorder.noteComm?.(r.from);
    }
  }
  const c = node.cases[idx];
  const cenv = new GoScope(env, 'block');
  rt.recorder.record({ type: 'CaseMatch', loc: c.head.loc, end: c.head.end }, cenv, d, cd, () => undefined);
  // 受信の case の文（v := <-ch・v, ok = <-ch）：<-ch は、選んだときに受け取った値を返す（unary の selRecv）
  if (c.comm) {
    rt.sched.cur.selRecv = { node: c.recvExpr, r: recv };
    yield evaluate(c.comm, cenv, rt, d, cd);
  }
  for (const s of c.consequent) {
    const r = yield evaluate(s, cenv, rt, d, cd);
    if (r instanceof BreakSignal && (!r.label || r.label === node.labelName)) return undefined;
    if (isSignal(r)) return r;
  }
  return undefined;
}

// ── sync（ADR-009 の 2） ──────────────────────────────────────────────────────

/** WaitGroup・Mutex の待っているゴルーチンの列（値の外に持つ。写した値は列を持たない） */
const syncWaiters = new WeakMap();
const waitersOf = (o) => { let q = syncWaiters.get(o); if (!q) syncWaiters.set(o, q = []); return q; };

/** WaitGroup の state（数は上位 32 ビット、待っている数は下位 32 ビット。本物と同じ） */
const wgCount = (wg) => Number(BigInt.asIntN(32, BigInt(wg.fields.state) >> 32n));
function wgSet(wg, count, waiters) {
  noteHeapWrite();
  wg.fields.state = norm((BigInt.asUintN(32, BigInt(count)) << 32n) | BigInt(waiters));
}

/** Mutex の state（ロック中 1・起こした相手がいる 2・待っている数 × 8。本物と同じ） */
function muSet(mu, locked, woken, waiters) {
  noteHeapWrite();
  mu.fields.state = (locked ? 1 : 0) | (woken ? 2 : 0) | (waiters << 3);
}

/**
 * sync のメソッド。待つもの（Wait・Lock）は本物の待ちの理由（sync.WaitGroup.Wait・sync.Mutex.Lock）で待つ。
 * 起こすときは、本物の semrelease と同じく、待っていた相手を次に動く席へ（自分は続ける）
 */
function* syncCall(p, rt) {
  const loc = p.node?.loc;
  const [recv, ...args] = p.args;
  const o = ptrLoad(recv);
  switch (p.name) {
    case 'sync.WaitGroup.Add': return wgAdd(o, Number(args[0]), rt, loc);
    case 'sync.WaitGroup.Done': return wgAdd(o, -1, rt, loc);
    case 'sync.WaitGroup.Wait': {
      if (wgCount(o) !== 0) {
        const q = waitersOf(o);
        wgSet(o, wgCount(o), q.length + 1);
        yield park(rt, 'sync.WaitGroup.Wait', q, {});
      }
      rt.race?.acquire(rt.sched.cur, o);
      return undefined;
    }
    case 'sync.WaitGroup.Go': {
      // 本物：Add(1) してから go func() { defer wg.Done(); f() }()
      wgAdd(o, 1, rt, loc);
      const f = args[0];
      const body = function* () {
        yield invoke(funcCall(f, [], p.node), null, rt, 1, 0);
        wgAdd(o, -1, rt, loc);
      };
      const g = rt.sched.spawn(body(), { name: 'sync.(*WaitGroup).Go.func1', kind: 'goroutine', createdAt: loc });
      rt.race?.fork(rt.sched.cur, g);
      return undefined;
    }
    case 'sync.Mutex.Lock': {
      // 起こされたら、もう一度ロックを試す（その間にほかのゴルーチンが取っていれば、列の先頭でまた待つ。本物の lockSlow）
      const q = waitersOf(o);
      let woken = false;
      for (;;) {
        const st = o.fields.state;
        if (!(st & 1)) { muSet(o, true, woken ? false : (st & 2) !== 0, q.length); rt.race?.acquire(rt.sched.cur, o); return undefined; }
        muSet(o, true, woken ? false : (st & 2) !== 0, q.length + 1);
        const g = rt.sched.cur;
        g.wait = 'sync.Mutex.Lock';
        if (woken) q.unshift({ g }); else q.push({ g });
        yield BLOCK;
        woken = true;
      }
    }
    default: {
      // sync.Mutex.Unlock（sync の native のメソッドはこれで全部）
      const st = o.fields.state;
      if (!(st & 1)) {
        const pn = new GoPanic('fatal', 'ロックしていない Mutex を Unlock しました', loc, 'fatal error: sync: unlock of unlocked mutex');
        pn.fatal = true;
        throw pn;
      }
      rt.race?.release(rt.sched.cur, o);
      const q = waitersOf(o);
      // 待っている相手がいて、まだ誰も起こしていなければ、1 つ起こす（起こされた相手がロックを取り直す）
      if (q.length && !(st & 2)) {
        const w = q.shift();
        muSet(o, false, true, q.length);
        rt.sched.ready(w.g);
      } else muSet(o, false, (st & 2) !== 0, q.length);
      return undefined;
    }
  }
}

/** WaitGroup の数を delta だけ変える。負になればパニック。0 になれば、待っていた全員を起こす */
function wgAdd(wg, delta, rt, loc) {
  const n = wgCount(wg) + delta;
  if (n < 0) {
    const en = 'sync: negative WaitGroup counter';
    const pn = new GoPanic('custom', 'WaitGroup の数が負になりました（Add より Done が多い）', loc, `panic: ${en}`);
    pn.value = en;
    throw pn;
  }
  if (delta < 0) rt.race?.release(rt.sched.cur, wg);
  const q = waitersOf(wg);
  if (n === 0 && q.length) {
    wgSet(wg, 0, 0);
    for (const w of q.splice(0)) rt.sched.ready(w.g);
    return undefined;
  }
  wgSet(wg, n, q.length);
  return undefined;
}

// ── スライス・複合リテラル ──────────────────────────────────────────────────────

/** スライスの元の配列（箱）。画面のメモリのビューで、スライスが共有する配列として見せる */
/**
 * スライスの元の配列の要素数の上限（暫定。Phase 2 で上限と説明を決め直す。報告書 8 節「大きなスライスのメモリ」）。
 * 記録はイベントごとに見えている配列を写して比べるので、巨大な配列は画面が固まる（本物の Go は動く）
 */
export const MAX_BACKING = 1 << 20;

/**
 * スタックに置く元の配列（ADR-011。本物は、エスケープしないスライスの元の配列をフレームに置く）。
 * 画面は、指すスライスのあるフレームの中に、名前のない箱として描く（言語プロファイルの frameBoxes）
 */
function stackArray(elemType, n, elems = null) {
  const a = makeArray(arrayOf(elemType, n), elems);
  a.__g.backing = true;
  a.__g.stack = true;
  return a;
}

function backingArray(elemType, cap, elems = null, loc = null) {
  if (cap > MAX_BACKING) {
    throw runtimePanic('other', `スライスが大きすぎます（要素 ${cap} 個。この可視化で扱えるのは ${MAX_BACKING} 個まで）`,
      `slice too large for the visualizer (${cap} elements, limit ${MAX_BACKING})`, loc);
  }
  const a = makeArray(arrayOf(elemType, cap), elems);
  a.__g.backing = true;
  return a;
}

function* sliceExpr(node, env, rt, d, cd) {
  const val = function* (n) { return n ? Number(yield value(n, env, rt, d, cd)) : null; };
  const kind = node.sliceKind;
  if (kind === 'string') {
    const s = yield value(node.object, env, rt, d, cd);
    const lo = (yield* val(node.low)) ?? 0, hi = (yield* val(node.high)) ?? s.length;
    checkSliceBounds(lo, hi, null, s.length, 'length', node.loc);
    return s.slice(lo, hi);
  }
  let arr, off, len, cap;
  if (kind === 'array') {
    if (node.derefArray) {
      const p = yield value(node.object, env, rt, d, cd);
      if (p === null) throw nilPanic(node.loc);
      arr = ptrLoad(p);
    } else arr = (yield place(node.object, env, rt, d, cd)).get();
    off = 0; len = arr.length; cap = arr.length;
  } else {
    const s = yield value(node.object, env, rt, d, cd);
    if (s === null) { arr = null; off = 0; len = 0; cap = 0; } else ({ array: arr, offset: off, len, cap } = s);
  }
  const lo = (yield* val(node.low)) ?? 0;
  const hi = (yield* val(node.high)) ?? len;
  const max = (yield* val(node.max)) ?? cap;
  checkSliceBounds(lo, hi, node.max ? max : null, cap, kind === 'array' ? 'length' : 'capacity', node.loc);
  if (arr === null) return null;
  return makeSlice(node.gtype, arr, off + lo, hi - lo, max - lo);
}

/**
 * 切り出し x[lo:hi]・x[lo:hi:max] の範囲を、本物と同じ順（max・hi・lo）・同じ文面で確かめる（runtime/error.go の boundsErrorFmts。
 * 負の数のときは、比べた相手を書かない boundsNegErrorFmts）。max が null なら 2 つの形。what は limit の呼び方（length・capacity）
 */
function checkSliceBounds(lo, hi, max, limit, what, loc) {
  const three = max !== null;
  const colon = three ? ':' : '';
  if (three && max < 0) throw sliceBoundsPanic(`[::${max}]`, loc);
  if (three && max > limit) throw sliceBoundsPanic(`[::${max}] with ${what} ${limit}`, loc);
  if (hi < 0) throw sliceBoundsPanic(`[:${hi}${colon}]`, loc);
  if (hi > (max ?? limit)) throw sliceBoundsPanic(three ? `[:${hi}:${max}]` : `[:${hi}] with ${what} ${limit}`, loc);
  if (lo < 0) throw sliceBoundsPanic(`[${lo}:${colon}]`, loc);
  if (lo > hi) throw sliceBoundsPanic(`[${lo}:${hi}${colon}]`, loc);
}

function sliceBoundsPanic(detail, loc) {
  return runtimePanic('slice', `スライスの範囲が正しくありません（${detail}）`, `slice bounds out of range ${detail}`, loc);
}

function* composite(node, t, env, rt, d, cd) {
  const u = under(t);
  const val = function* (n, et) {
    return conv(n.type === 'CompositeLiteral' && !n.typeExpr ? yield elided(n, et, env, rt, d, cd) : yield value(n, env, rt, d, cd), n.gtype, et);
  };
  switch (u.kind) {
    case 'struct': {
      const fields = {};
      for (const el of node.elements) {
        const f = u.fields.find(x => x.name === el.field);
        fields[el.field] = yield* val(el.value, f.type);
      }
      return makeStruct(t, fields);
    }
    case 'array': {
      const a = makeArray(t);
      for (const el of node.elements) a[el.index] = yield* val(el.value, u.elem);
      return a;
    }
    case 'slice': {
      const n = node.litLen;
      const arr = node.stackArray && rt.optimize ? stackArray(u.elem, n) : backingArray(u.elem, n);
      for (const el of node.elements) arr[el.index] = yield* val(el.value, u.elem);
      return makeSlice(t, arr, 0, n, n);
    }
    case 'map': {
      const m = makeMap(t);
      for (const el of node.elements) {
        const k = yield* val(el.key, u.key);
        mapSet(m, k, yield* val(el.value, u.elem));
      }
      return m;
    }
  }
  return null;
}

/** 型を省いた入れ子の複合リテラル（[]Point{{1, 2}} の {1, 2}・[]*Point{{1, 2}} は &Point{1, 2}） */
function* elided(n, et, env, rt, d, cd) {
  const tok = rt.recorder.enter(n, env, d, cd);
  let v = yield composite(n, n.litType, env, rt, d + 1, cd);
  if (n.elidedPtr) { v.__g.heap = true; v = ptrTo(v); }
  rt.recorder.exit(tok, v);
  return v;
}

// ── 型アサーション ─────────────────────────────────────────────────────────────

function typeAssert(v, node, commaOk) {
  const t = node.assertType;
  const ok = v !== null && dynamicTypeIs(v, t);
  if (commaOk) return tuple([ok ? (isIface(t) ? v : v.v) : zeroValue(t), ok]);
  if (!ok) {
    const it = typeString(node.expression.gtype, true);
    const has = v === null ? 'nil' : typeString(v.t, true);
    const want = typeString(t, true);
    // 本物（runtime の TypeAssertionError）と同じ文面。インターフェース型への変換は、元の型を書かず（interface is nil）、
    // nil でなければ、名前の順で最初に足りないメソッドを書く
    let ja = `インターフェースの値の型は ${has} で、${want} ではありません`;
    let msg = `interface conversion: ${it} is ${has}, not ${want}`;
    if (isIface(t) && v === null) {
      ja = `インターフェースの値は nil で、${want} ではありません`;
      msg = `interface conversion: interface is nil, not ${want}`;
    } else if (isIface(t)) {
      const miss = [...under(t).methods].map(m => m.name).sort().find(name => !findMethod(v.t, name));
      ja = `型 ${has} は ${want} を満たしません（メソッド ${miss} がありません）`;
      msg = `interface conversion: ${has} is not ${want}: missing method ${miss}`;
    }
    const p = new GoPanic('conversion', ja, node.loc, `panic: ${msg}`);
    p.value = box({ __type__: 'GoError', msg }, RUNTIME_ERROR);
    throw p;
  }
  return isIface(t) ? v : copyValue(v.v);
}

/** インターフェースの値（nil でない）の動的な型が t か（t がインターフェースなら、それを満たすか） */
function dynamicTypeIs(v, t) {
  return isIface(t) ? implementsAt(v.t, t) : identical(v.t, t) || typeString(v.t, true) === typeString(t, true);
}

function implementsAt(dyn, it) {
  return under(it).methods.every(m => !!findMethod(dyn, m.name));
}

// ── 関数 ───────────────────────────────────────────────────────────────────────

/** 関数の値（画面がユーザー定義の関数の呼び出しと見なす形。JavaVisualizer の ADR-003） */
function fnValue(decl, rt) {
  let v = rt.fnValues.get(decl);
  if (!v) {
    v = { __type__: 'JSFunction', name: decl.displayName ?? decl.id?.name, params: decl.params.map(p => p.name) };
    Object.defineProperty(v, 'decl', { value: decl, enumerable: false });
    rt.fnValues.set(decl, v);
  }
  return v;
}

/** 関数リテラル（クロージャ）：作った所のスコープを覚える */
function closure(node, env, rt) {
  const v = { __type__: 'JSFunction', name: node.displayName, params: node.params.map(p => p.name) };
  Object.defineProperty(v, 'decl', { value: node, enumerable: false });
  Object.defineProperty(v, 'env', { value: env, enumerable: false });
  return v;
}

/**
 * メソッドの値 x.M（呼ばずに使うメソッド）：評価したときにレシーバを決めた関数の値。
 * 値のレシーバはその時点で写し（あとで x を変えても変わらない）、ポインタのレシーバはポインタを覚える（共有する）。
 * インターフェースは、その時点の動的な型のメソッドを選ぶ（nil ならパニック）
 */
function* methodValue(node, env, rt, d, cd) {
  const m = node.method;
  let recv, decl;
  if (m.kind === 'imethod') {
    return ifaceMethodValue(embeddedRecv(yield value(node.object, env, rt, d, cd), m.path, false, node.loc), node.property.name, node.loc);
  } else {
    if (node.needAddr) recv = embeddedRecv((yield place(node.object, env, rt, d + 1, cd)).ptr(), m.path, true, node.loc);
    else recv = embeddedRecv(yield value(node.object, env, rt, d, cd), m.path, m.ptrRecv, node.loc);
    if (!m.ptrRecv) {
      if (isGoPtr(recv)) recv = ptrLoad(recv);
      else if (recv === null && isPointer(node.object.gtype)) throw nilPanic(node.loc);
      recv = copyValue(recv);
    }
    decl = m.method.decl;
  }
  return boundMethod(decl, { recv });
}

/** インターフェースの値 iv のメソッド name の値（その時点の動的な型のメソッド。埋め込んだフィールドから上がってきたメソッドも） */
function ifaceMethodValue(iv, name, loc) {
  if (iv === null) throw nilPanic(loc, `nil のインターフェースのメソッド ${name} を取り出そうとしました`);
  const found = findMethod(iv.t, name);
  if (found?.promoted) {
    const target = promotedTarget(iv.v, iv.t, found.promoted, loc);
    if (target.iv !== undefined) return ifaceMethodValue(target.iv, name, loc);
    if (target.method.decl) return boundMethod(target.method.decl, { recv: target.recv });
  }
  if (found?.builtin) return boundMethod({ displayName: 'Error', params: [] }, { errorMsg: iv.v.msg });
  if (!found?.decl) throw new GoPanic('other', `${typeString(iv.t)} にはメソッド ${name} がありません`, loc, `panic: method ${name} not found`);
  if (!found.ptrRecv && isGoPtr(iv.v) && iv.v === null) throw nilPanic(loc);
  return boundMethod(found.decl, { recv: found.ptrRecv ? iv.v : copyValue(isGoPtr(iv.v) ? ptrLoad(iv.v) : iv.v) });
}

/** メソッドの式 T.M・(*T).M の関数の値（呼ぶと、最初の引数をレシーバにする） */
function methodExprValue(me) {
  if (me.iface) {
    const v = { __type__: 'JSFunction', name: me.name, params: ['_', ...Array(me.arity).fill('_')] };
    Object.defineProperty(v, 'methodExpr', { value: me, enumerable: false });
    return v;
  }
  const v = { __type__: 'JSFunction', name: me.name, params: [me.decl.recv?.name ?? '_', ...me.decl.params.map(p => p.name)] };
  Object.defineProperty(v, 'decl', { value: me.decl, enumerable: false });
  Object.defineProperty(v, 'methodExpr', { value: me, enumerable: false });
  return v;
}

/** メソッドの式で呼ぶときのレシーバ（値のレシーバは写す。(*T).M で nil を渡すと、本物と同じパニック） */
function methodExprRecv(me, arg, loc) {
  if (arg === null && me.viaPtr && (me.path.length > 0 || !me.ptrRecv)) {
    if (me.path.length > 0) throw nilPanic(loc);
    throw new GoPanic('nil', `nil のポインタで、値のレシーバのメソッド ${me.panicName} を呼ぼうとしました（ポインタが nil です）`, loc,
      `panic: value method ${me.panicName} called using nil ${me.recvTypeName} pointer`);
  }
  const recv = embeddedRecv(arg, me.path, me.ptrRecv, loc);
  if (me.ptrRecv) return recv;
  return copyValue(isGoPtr(recv) ? ptrLoad(recv) : recv);
}

/** レシーバを決めたメソッドの関数の値（画面には関数として見せる。レシーバは見せない） */
function boundMethod(decl, { recv, errorMsg }) {
  const v = { __type__: 'JSFunction', name: decl.displayName ?? decl.id?.name, params: decl.params.map(p => p.name) };
  Object.defineProperty(v, 'decl', { value: decl, enumerable: false });
  Object.defineProperty(v, 'recv', { value: recv, enumerable: false });
  if (errorMsg !== undefined) Object.defineProperty(v, 'errorMsg', { value: errorMsg, enumerable: false });
  return v;
}

/** 動的な型 t のメソッド（t か、t の指す型の）。{ decl, ptrRecv } */
function findMethod(t, name) {
  if (!t) return null;
  if (t === ERROR_STRING || t.builtinError) return name === 'Error' ? { builtin: 'Error' } : null;
  if (t.kind === 'named' && t.methods.has(name)) {
    const m = t.methods.get(name);
    return m.ptrRecv ? null : m;
  }
  if (t.kind === 'pointer' && t.elem.kind === 'named' && t.elem.methods.has(name)) return t.elem.methods.get(name);
  // 埋め込んだフィールドから上がってきたメソッド（呼ぶときは promotedTarget でレシーバをたどる）
  const m = promotedMethod(t, name);
  return m ? { promoted: m, type: m.method.type } : null;
}

/**
 * 埋め込んだフィールドから上がってきたメソッド m（promotedMethod の結果）の呼ぶ先：値 v（動的な型 t）から埋め込んだフィールドをたどる
 * （途中の nil のポインタは、本物と同じ nil の参照のパニック）。
 * @returns {{ iv: object }|{ recv: any, method: object }} 埋め込んだインターフェースならその値、ほかはレシーバとメソッド
 */
function promotedTarget(v, t, m, loc) {
  let cur = v;
  for (const field of m.path) {
    if (isPointer(t)) { if (cur === null) throw nilPanic(loc); cur = ptrLoad(cur); t = under(t).elem; }
    t = under(t).fields.find(x => x.name === field).type;
    cur = cur.fields[field];
  }
  if (m.kind === 'imethod') return { iv: cur };
  let recv = cur;
  if (m.ptrRecv) {
    if (!isPointer(t)) recv = isGoArray(cur) || isGoStruct(cur) ? ptrTo(cur) : cur;
  } else {
    if (isPointer(t)) { if (cur === null) throw nilPanic(loc); recv = ptrLoad(cur); }
    recv = copyValue(recv);
  }
  return { recv, method: m.method };
}

/**
 * 呼び出しの準備：呼ぶ先と引数を評価する（defer は準備だけして、関数の終わりに呼ぶ）
 * @returns {{ kind, fn?, recv?, args, name, builtin?, pkg? }}
 */
function* prepareCall(node, env, rt, d, cd) {
  const callee = node.callee;
  const val = (n) => value(n, env, rt, d, cd);
  switch (node.callKind) {
    case 'builtin': return { kind: 'builtin', name: node.builtin, node, args: yield builtinArgs(node, env, rt, d, cd) };
    case 'pkg': {
      rt.recorder.record(callee, env, d, cd, () => ({ __type__: 'JSFunction', name: node.pkgFunc, params: [], builtin: true }));
      return { kind: 'pkg', name: node.pkgFunc, args: yield argValues(node, env, rt, d, cd), node };
    }
    case 'method': {
      const m = callee.method;
      // レシーバ（呼ぶ先の式の記録の中で評価する）
      let recv, f;
      const tok = rt.recorder.enter(callee, env, d, cd);
      if (m.method.native) {
        // パッケージの型のメソッド（bufio.Scanner の Scan など）：ポインタのレシーバを先に渡して、パッケージの関数として呼ぶ
        recv = callee.needAddr ? (yield place(callee.object, env, rt, d + 1, cd)).ptr() : yield val(callee.object);
        rt.recorder.exit(tok, { __type__: 'JSFunction', name: m.method.native, params: [], builtin: true });
        const args = yield argValues(node, env, rt, d, cd);
        if (recv === null) throw nilPanic(node.loc);
        return { kind: 'pkg', name: m.method.native, args: [recv, ...args], node };
      }
      if (m.kind === 'imethod') {
        recv = embeddedRecv(yield val(callee.object), m.path, false, node.loc);
        f = { __type__: 'JSFunction', name: callee.property.name, params: [] };
      } else {
        if (callee.needAddr) recv = embeddedRecv((yield place(callee.object, env, rt, d + 1, cd)).ptr(), m.path, true, node.loc);
        else recv = embeddedRecv(yield val(callee.object), m.path, m.ptrRecv, node.loc);
        f = fnValue(m.method.decl, rt);
      }
      rt.recorder.exit(tok, f);
      const args = yield argValues(node, env, rt, d, cd);
      if (m.kind === 'imethod') return ifaceCall(recv, callee.property.name, args, node);
      if (!m.ptrRecv) {
        if (isGoPtr(recv)) recv = ptrLoad(recv);
        else if (recv === null && isPointer(callee.object.gtype)) throw nilPanic(node.loc);
        recv = copyValue(recv);
      }
      return { kind: 'user', fn: m.method.decl, recv, args, node };
    }
    default: {
      const tok = rt.recorder.enter(callee, env, d, cd);
      const f = callee.type === 'Identifier' && callee.ref?.kind === 'func' ? fnValue(callee.ref.decl, rt) : yield val(callee);
      rt.recorder.exit(tok, f);
      const args = yield argValues(node, env, rt, d, cd);
      return funcCall(f, args, node);
    }
  }
}

/** パッケージの関数を呼ばずに使ったときの値（実行ごとに 1 つ。呼ぶとパッケージの関数として動く） */
function pkgFuncValue(name, rt) {
  rt.pkgFuncValues ??= new Map();
  let v = rt.pkgFuncValues.get(name);
  if (!v) {
    v = { __type__: 'JSFunction', name, params: [], builtin: true };
    Object.defineProperty(v, 'pkgFunc', { value: name, enumerable: false });
    rt.pkgFuncValues.set(name, v);
  }
  return v;
}

/** パッケージの変数の値（os.Stdin は実行ごとに 1 つの *os.File。strconv.ErrSyntax・ErrRange・io.EOF） */
function pkgVarValue(name, rt) {
  if (name === 'os.Stdout' || name === 'os.Stderr') return osFile(rt, name);
  if (name !== 'os.Stdin') return strconvSentinel(rt, name);
  return (rt.osStdin ??= ptrTo(makeStruct(OS_FILE)));
}

/** インターフェースの値 iv のメソッド name を呼ぶ準備（動的な型のメソッドを選ぶ。nil ならパニック） */
function ifaceCall(iv, name, args, node) {
  if (iv === null) throw nilPanic(node.loc, `nil のインターフェースのメソッド ${name} を呼ぼうとしました`);
  const found = findMethod(iv.t, name);
  if (found?.promoted) {
    const target = promotedTarget(iv.v, iv.t, found.promoted, node.loc);
    if (target.iv !== undefined) return ifaceCall(target.iv, name, args, node);
    if (target.method.native) return { kind: 'pkg', name: target.method.native, args: [target.recv, ...args], node };
    return { kind: 'user', fn: target.method.decl, recv: target.recv, args, node };
  }
  if (found?.builtin) return { kind: 'errorMethod', recv: iv.v, args };
  // パッケージの型のメソッド（sort.IntSlice の Len・sort.Reverse の Less など）：レシーバを先に渡して、パッケージの関数として呼ぶ
  if (found?.native) return { kind: 'pkg', name: found.native, args: [iv.v, ...args], node };
  if (!found) throw new GoPanic('other', `${typeString(iv.t)} にはメソッド ${name} がありません`, node.loc, `panic: method ${name} not found`);
  const r = found.ptrRecv ? iv.v : (isGoPtr(iv.v) ? copyValue(ptrLoad(iv.v)) : copyValue(iv.v));
  if (!found.ptrRecv && isGoPtr(iv.v) && iv.v === null) throw nilPanic(node.loc);
  return { kind: 'user', fn: found.decl, recv: r, args, node };
}

/** 関数の値 f を呼ぶ準備（クロージャ・メソッドの値・メソッドの式） */
function funcCall(f, args, node) {
  if (f === null) throw nilPanic(node.loc, 'nil の関数を呼ぼうとしました');
  if (f.errorMsg !== undefined) return { kind: 'errorMethod', recv: { msg: f.errorMsg }, args };
  if (f.pkgFunc) return { kind: 'pkg', name: f.pkgFunc, args, node };
  // 組み込みのジェネレーター関数を持つ関数の値（iter.Pull の next・stop、コルーチンに渡す yield）
  if (f.native) return { kind: 'native', f, args, node };
  if (f.methodExpr) {
    const [first, ...rest] = args;
    if (f.methodExpr.iface) return ifaceCall(first, f.methodExpr.method, rest, node);
    return { kind: 'user', fn: f.decl, recv: methodExprRecv(f.methodExpr, first, node.loc), args: rest, node };
  }
  // メソッドの値：値のレシーバは、呼ぶたびに覚えた値を写して渡す（呼んだ先で変えても、次の呼び出しに残らない）
  const recv = f.recv !== undefined && !f.decl.ptrRecv ? copyValue(f.recv) : f.recv;
  return { kind: 'user', fn: f.decl, closureEnv: f.env, recv, args, node };
}

/** 埋め込んだフィールドの中のレシーバをたどる */
function embeddedRecv(v, path, wantPtr, loc) {
  let cur = v;
  for (const name of path) {
    // 途中の nil のポインタ：本物と同じ nil の参照のパニック（p.M() で p が nil の *Outer）
    if (cur === null) throw nilPanic(loc);
    if (isGoPtr(cur)) cur = ptrLoad(cur);
    const f = cur.fields[name];
    cur = isGoArray(f) || isGoStruct(f) ? (wantPtr ? ptrTo(f) : f) : f;
  }
  return cur;
}

/** 引数の値（可変長の引数はスライスにまとめる。f(g()) は g の戻り値を引数に） */
function* argValues(node, env, rt, d, cd) {
  const ft = under(node.callee.gtype);
  const ps = ft.params;
  let raw, types;
  if (node.tupleArg) {
    const r = yield value(node.arguments[0], env, rt, d, cd);
    raw = r.values;
    types = node.arguments[0].gtype.types;
  } else {
    raw = [];
    for (const a of node.arguments) raw.push(yield value(a, env, rt, d, cd));
    types = node.arguments.map(a => a.gtype);
  }
  if (!ft.variadic || node.spread) return raw.map((v, i) => conv(v, types[i], ps[i]));
  const fixed = ps.length - 1;
  const st = ps[fixed];
  const et = under(st).elem;
  const rest = raw.slice(fixed).map((v, i) => conv(v, types[fixed + i], et));
  const out = raw.slice(0, fixed).map((v, i) => conv(v, types[i], ps[i]));
  out.push(rest.length ? makeSlice(st, backingArray(et, rest.length, rest), 0, rest.length, rest.length) : null);
  return out;
}

function* call(node, env, rt, d, cd) {
  if (node.callKind === 'conversion') return conversion(yield value(node.arguments[0], env, rt, d, cd), node.arguments[0].gtype, node.convType, node);
  const prepared = yield prepareCall(node, env, rt, d, cd);
  return yield invoke(prepared, env, rt, d, cd);
}

/** ゴルーチンの名前（呼んだ関数の名前。関数リテラルは本物と同じ main.func1 の形） */
function goName(p, call) {
  if (p.kind === 'user') return p.fn.displayName ?? p.fn.id?.name ?? 'func';
  if (p.kind === 'pkg') return p.name;
  return call.callee?.name ?? 'func';
}

/** 準備した呼び出しを行う */
function* invoke(p, env, rt, d, cd) {
  switch (p.kind) {
    case 'builtin': return yield builtin(p, env, rt, d, cd);
    case 'native': return yield p.f.native(p.args, rt, d, cd, p.node);
    case 'pkg':
      if (p.name === 'iter.Pull' || p.name === 'iter.Pull2') return iterPull(p, rt);
      if (ITER_STD.has(p.name)) return yield iterStd(p, rt, d, cd);
      if (p.name === 'slices.Clone') return cloneSlice(under(p.node.callee.gtype).results[0], p.args[0], p.node.loc);
      if (SLICES_STD.has(p.name)) return yield slicesStd(p, rt, d, cd);
      if (p.name === 'runtime.Gosched') { yield GOSCHED; return undefined; }
      // 本物は iter.Pull の時点でコルーチンを作る。エンジンは最初の手渡しで作るので、まだ動き始めていない Pull も数える
      if (p.name === 'runtime.NumGoroutine') return rt.sched.all.filter(g => g.state !== 'done').length + (rt.pullsNotStarted ?? 0);
      if (p.name.startsWith('sync.')) return yield syncCall(p, rt);
      if (p.name === 'time.Sleep' || p.name === 'time.After') return yield timeCall(p, rt);
      return callPackage(p.name, p.args, pkgCtx(p.node, rt, d, cd));
    case 'errorMethod': return p.recv.msg;
    case 'user': return yield callFunction(p.fn, p.args, rt, d, cd, p.node?.loc, { recv: p.recv, closureEnv: p.closureEnv, callNode: p.node });
  }
  return undefined;
}

/** イテレーターを返す・受け取る標準の関数（ADR-010 の 3。P8-006）。maps の Clone・Copy・DeleteFunc・Equal は builtins.js */
const ITER_STD = new Set(['slices.All', 'slices.Values', 'slices.Backward', 'slices.Collect', 'slices.Sorted', 'slices.AppendSeq',
  'maps.Keys', 'maps.Values', 'maps.All', 'maps.Collect', 'maps.Insert']);

/**
 * イテレーターを返す関数は、組み込みのジェネレーターを持つ関数の値（iter.Pull の next と同じ形）を返す。名前は本物と同じ slices.All[...].func1。
 * 受け取る関数（Collect・Sorted・AppendSeq・Insert）は、組み込みの yield を渡して seq を呼ぶ。
 * seq が利用者の関数なら、今の総称関数（slices.SortFunc の比べる関数）と同じく、ステップで中に入れる
 */
function* iterStd(p, rt, d, cd) {
  const { name, args, node } = p;
  const ft = under(node.callee.gtype);
  const fn = (nm, params, native) => ({ __type__: 'JSFunction', name: nm, params, native });
  const call = (f, vals, d2, cd2) => invoke(funcCall(f, vals, node), null, rt, d2, cd2);
  const iterFn = (each) => fn(`${name}[...].func1`, ['yield'], function* ([y], _rt, d2, cd2) {
    yield* each(function* (...vals) { return Boolean(yield call(y, vals, d2, cd2)); });
  });
  switch (name) {
    case 'slices.All': case 'slices.Values': case 'slices.Backward': {
      const s = args[0];
      const n = s ? s.len : 0;
      return iterFn(function* (y) {
        for (let k = 0; k < n; k++) {
          const i = name === 'slices.Backward' ? n - 1 - k : k;
          const v = s.array[s.offset + i];
          if (!(yield* (name === 'slices.Values' ? y(v) : y(i, v)))) return;
        }
      });
    }
    case 'maps.Keys': case 'maps.Values': case 'maps.All': {
      // range m と同じ：始めのキーの並びを覚え、途中で消えたキーは飛ばす
      const m = args[0];
      const keys = m ? m.items.map(it => it.k) : [];
      return iterFn(function* (y) {
        for (const k of keys) {
          const v = mapGet(m, k);
          if (v === undefined) continue;
          if (!(yield* (name === 'maps.Keys' ? y(k) : name === 'maps.Values' ? y(v) : y(k, v)))) return;
        }
      });
    }
    case 'slices.Collect': case 'slices.Sorted': case 'slices.AppendSeq': {
      const st = ft.results[0];
      let out = name === 'slices.AppendSeq' ? args[0] : null;
      const seq = name === 'slices.AppendSeq' ? args[1] : args[0];
      yield call(seq, [fn(`${name}[...].func1`, ['v'], function* ([v]) { out = appendOne(st, out, v, node.loc); return true; })], d, cd);
      if (name === 'slices.Sorted' && out && out.len > 1) {
        const part = out.array.slice(out.offset, out.offset + out.len).sort(cmpCompare);
        noteHeapWrite();
        part.forEach((v, i) => { out.array[out.offset + i] = v; });
      }
      return out;
    }
    default: {   // maps.Collect・maps.Insert（ITER_STD の残り）
      const m = name === 'maps.Collect' ? makeMap(ft.results[0]) : args[0];
      const seq = name === 'maps.Collect' ? args[0] : args[1];
      yield call(seq, [fn(`${name}[...].func1`, ['k', 'v'], function* ([k, v]) {
        if (m === null) throw runtimePanic('nil-map', 'nil の map（make で作っていない map）に書き込もうとしました', 'assignment to entry in nil map', node.loc);
        mapSet(m, k, copyValue(v));
        return true;
      })], d, cd);
      return name === 'maps.Collect' ? m : undefined;
    }
  }
}

/**
 * slices.Clone(s)：本物の append(S{}, s...) と同じ（nil は nil のまま。容量は append の増やし方なので、len より大きいことがある）。
 * 要素は代入と同じ写し（浅い写し）。main の中でも、append のスタックの入れ物は使わない（go1.27.4 で実測。台帳 XR-064）
 */
function cloneSlice(st, s, loc) {
  if (s === null) return null;
  const et = under(st).elem;
  const cap = s.len === 0 ? 0 : growCap(s.len, 0, et);
  const arr = backingArray(et, cap, null, loc);
  for (let i = 0; i < s.len; i++) arr[i] = copyValue(s.array[s.offset + i]);
  return makeSlice(st, arr, 0, s.len, cap);
}

/** 利用者の関数を呼ぶ・元の配列を書き換える slices の関数（1 つずつ本物の slices.go・sort.go の写し） */
const SLICES_STD = new Set(['IndexFunc', 'ContainsFunc', 'Insert', 'Delete', 'DeleteFunc', 'Compact', 'Concat', 'MaxFunc', 'MinFunc'].map(n => `slices.${n}`));

function* slicesStd(p, rt, d, cd) {
  const { name, args, node } = p;
  const s = args[0];
  const len = s?.len ?? 0;
  const at = (i) => s.array[s.offset + i];
  const put = (i, v) => storeElem(s.array, s.offset + i, v);
  const call = (f, ...vals) => invoke(funcCall(f, vals.map(copyValue), node), null, rt, d, cd);
  const cut = (n) => makeSlice(s.__g.type, s.array, s.offset, n, s.cap);
  /** 使わなくなった要素をゼロ値にする（本物の clear(s[from:])） */
  const zero = (from) => { for (let i = from; i < len; i++) put(i, zeroValue(under(s.__g.type).elem)); };
  switch (name) {
    case 'slices.IndexFunc': case 'slices.ContainsFunc': {
      let k = 0;
      while (k < len && !(yield call(args[1], at(k)))) k++;
      return name === 'slices.ContainsFunc' ? k < len : k < len ? k : -1;
    }
    case 'slices.MaxFunc': case 'slices.MinFunc': {
      if (!len) {
        const p2 = new GoPanic('custom', `${name} に空のスライスを渡しました（最大・最小がありません）`, node.loc, `panic: ${name}: empty list`);
        p2.value = box(`${name}: empty list`, T.string);
        throw p2;
      }
      let m = copyValue(at(0));
      for (let i = 1; i < len; i++) {
        const c = Number(yield call(args[1], at(i), m));
        if (name === 'slices.MaxFunc' ? c > 0 : c < 0) m = copyValue(at(i));
      }
      return m;
    }
    case 'slices.Insert': {
      const i = Number(args[1]);
      checkSliceBounds(i, len, null, len, 'capacity', node.loc);   // s[i:]
      const v = sliceElems(args[2]).map(copyValue);   // 先に写す（同じ配列の一部を挿入しても、ずらす前の値になる）
      const m = v.length;
      if (!m) return s;
      const st = under(node.callee.gtype).results[0];
      if (len + m > (s?.cap ?? 0)) {
        const et = under(st).elem;
        const cap = growCap(len + m, s?.cap ?? 0, et);
        const arr = backingArray(et, cap, null, node.loc);
        for (let k = 0; k < i; k++) arr[k] = copyValue(at(k));
        v.forEach((x, k) => { arr[i + k] = x; });
        for (let k = i; k < len; k++) arr[k + m] = copyValue(at(k));
        return makeSlice(st, arr, 0, len + m, cap);
      }
      noteHeapWrite();
      for (let k = len - 1; k >= i; k--) put(k + m, copyValue(at(k)));
      v.forEach((x, k) => put(i + k, x));
      return cut(len + m);
    }
    case 'slices.Delete': {
      const i = Number(args[1]), j = Number(args[2]);
      checkSliceBounds(i, j, len, len, 'capacity', node.loc);   // s[i:j:len(s)]
      if (i === j) return s;
      noteHeapWrite();
      for (let k = j; k < len; k++) put(i + k - j, copyValue(at(k)));
      zero(len - (j - i));
      return cut(len - (j - i));
    }
    case 'slices.DeleteFunc': {
      let i = 0;
      while (i < len && !(yield call(args[1], at(i)))) i++;
      if (i === len) return s;
      for (let j = i + 1; j < len; j++) {
        const v = copyValue(at(j));
        if (!(yield call(args[1], v))) { noteHeapWrite(); put(i++, v); }
      }
      noteHeapWrite();
      zero(i);
      return cut(i);
    }
    case 'slices.Compact': {
      let k = 1;
      while (k < len && !valuesEqual(at(k), at(k - 1))) k++;
      if (k >= len) return s;
      noteHeapWrite();
      const xs = sliceElems(s).map(copyValue);   // 書き換える前の値どうしを比べる（本物は、まだ書き換えていない所だけを読む）
      for (let i = k + 1; i < len; i++) if (!valuesEqual(xs[i], xs[i - 1])) put(k++, xs[i]);
      zero(k);
      return cut(k);
    }
    default: {   // slices.Concat
      const all = sliceElems(s).flatMap(sliceElems);
      if (!all.length) return null;
      const st = under(node.callee.gtype).results[0];
      const et = under(st).elem;
      const cap = growCap(all.length, 0, et);
      const arr = backingArray(et, cap, null, node.loc);
      all.forEach((v, i) => { arr[i] = copyValue(v); });
      return makeSlice(st, arr, 0, all.length, cap);
    }
  }
}

/** append(s, v) の 1 つ分（容量が足りなければ、append と同じ増やし方で新しい配列に写す） */
function appendOne(st, s, v, loc) {
  const et = under(st).elem;
  const len = s?.len ?? 0, cap = s?.cap ?? 0;
  if (s && len < cap) {
    noteHeapWrite();
    storeElem(s.array, s.offset + len, copyValue(v));
    return makeSlice(st, s.array, s.offset, len + 1, cap);
  }
  const newCap = growCap(len + 1, cap, et);
  const arr = backingArray(et, newCap, null, loc);
  for (let i = 0; i < len; i++) arr[i] = s.array[s.offset + i];
  arr[len] = copyValue(v);
  return makeSlice(st, arr, 0, len + 1, newCap);
}

/**
 * iter.Pull・iter.Pull2（ADR-010 の 2）：seq をコルーチン（種類 generator の流れ）で動かす next と stop を返す。本物の iter.go と同じ動き：
 * - 最初の next()（か stop()）でコルーチンを作って動かし始める。next() はコルーチンに手渡し、seq が yield(v) で止まると v, true を返す
 * - seq が終わったら（コルーチンも終わり）、next() はゼロ値と false。stop() は止まっている yield に false を返して最後まで走らせる
 * - seq の中の panic は、コルーチンの中で受け止めて、next()・stop() を呼んだ側で同じ値で投げ直す
 * 手渡しは同期なので、データ競合の検出には release・acquire で知らせる
 */
function iterPull(p, rt) {
  const [seq] = p.args;
  const node = p.node;
  const loc = node?.loc;
  const two = p.name === 'iter.Pull2';
  const vts = under(under(node.callee.gtype).results[0]).results.slice(0, -1);
  const zeros = () => vts.map(t => zeroValue(t));
  const st = { done: false, yieldNext: false, vals: zeros(), ok: false, panic: null, g: null };
  rt.pullsNotStarted = (rt.pullsNotStarted ?? 0) + 1;
  const fn = (name, params, native) => ({ __type__: 'JSFunction', name, params, native });
  function* handoff(how) {
    rt.race?.release(rt.sched.cur, st);
    yield new Handoff(how === 'next' ? st.g : st.g.coroCaller, how);
    rt.race?.acquire(rt.sched.cur, st);
  }
  const yieldFn = fn('iter.Pull[...].func1.1', two ? ['k', 'v'] : ['v'], function* (args, _rt, _d, _cd, callNode) {
    if (st.done) return false;
    // yield を外に持ち出して、next を呼ばずに呼んだ（位置は yield を呼んだ所）
    if (!st.yieldNext) throw new GoPanic('custom', 'iter.Pull の yield を、next を呼ぶ前にもう一度呼びました', callNode?.loc ?? loc, 'panic: iter.Pull: yield called again before next');
    st.yieldNext = false;
    st.vals = args;
    st.ok = true;
    yield* handoff('yield');
    return !st.done;
  });
  function* body(cd) {
    rt.race?.acquire(rt.sched.cur, st);
    if (!st.done) {
      try {
        yield invoke(funcCall(seq, [yieldFn], node), null, rt, 1, cd);
        st.vals = zeros();
        st.ok = false;
      } catch (e) {
        if (!(e instanceof GoPanic) || e.fatal) throw e;
        st.panic = e;
      }
    }
    st.done = true;
    rt.race?.release(rt.sched.cur, st);
  }
  // 手渡して、戻ってきたら seq の panic を投げ直す。コルーチンは最初の手渡しで作る（深さは最初に呼んだ所に合わせる）
  function* resume(cd) {
    if (!st.g) {
      rt.pullsNotStarted--;
      // fname：デッドロックの一覧に出す関数（本物のスタックの利用者のフレーム main.Count・main.main.func1）
      st.g = rt.sched.coro(body(cd), { name: `iter.Pull: ${seq?.name ?? 'func'}`, fname: seq?.name ?? 'func', createdAt: loc });
    }
    yield* handoff('next');
    if (st.panic) throw st.panic;
  }
  const next = fn(`iter.Pull${two ? '2' : ''}[...].func2`, [], function* (_args, _rt, _d, cd) {
    if (st.done) return tuple([...zeros(), false]);
    st.yieldNext = true;
    yield* resume(cd);
    return tuple([...st.vals, st.ok]);
  });
  const stop = fn(`iter.Pull${two ? '2' : ''}[...].func3`, [], function* (_args, _rt, _d, cd) {
    if (st.done) return undefined;
    st.done = true;
    yield* resume(cd);
    return undefined;
  });
  // next・stop がどのコルーチン（流れ）のものか（メモリのビューが、止まっているコルーチンの箱へ矢印を引く。XR-027）。
  // 関数の値はトレースの写しでも同じ物なので、getter で後から作られた流れの番号を返す。列挙しない（トレースの比べ・JSON に出さない）
  for (const f of [next, stop]) Object.defineProperty(f, 'coroId', { get: () => st.g?.id ?? null, enumerable: false });
  return tuple([next, stop]);
}

/**
 * パッケージの関数に渡す道具（fmt が String()・Error() を呼ぶ・os.Exit・入力）。パッケージの関数は普通の関数なので、
 * 利用者のメソッドを呼び戻すときは、その場で入れ子の駆動役を回して最後まで動かす（ADR-005 の決定の 4）
 */
function pkgCtx(node, rt, d, cd) {
  return {
    rt, node, loc: node?.loc,
    write: (s) => rt.write(s),
    callMethod: (v, t, name) => drive(callMethodOf(v, t, name, rt, d, cd, node?.loc)),
    // sort.Slice の less・sort.Sort の Less・Swap・Len（利用者の関数を、パッケージの関数の中から呼ぶ）
    callFunc: (f, args) => drive(invoke(funcCall(f, args, node), null, rt, d, cd)),
    callIfaceMethod: (iv, name, args) => drive(invoke(ifaceCall(iv, name, args, node), null, rt, d, cd)),
    // 動的な型 t のメソッド（errors.Is が Is・Unwrap の形を調べる）
    findMethod: (t, name) => findMethod(t, name),
    panic: (kind, ja, en) => runtimePanic(kind, ja, en, node?.loc),
    // panic("invalid argument to Intn") のような、値が文字列のパニック（rand。ADR-014）
    stringPanic: (ja, en) => {
      const p = new GoPanic('custom', ja, node?.loc, `panic: ${en}`);
      p.value = box(en, T.string);
      return p;
    },
    // 値が Go の文字列（バイトの列）s のパニック（log.Panic。panic(s) と同じ）
    textPanic: (s) => {
      const p = new GoPanic('custom', `panic が呼ばれました：${decodeText(s)}`, node?.loc, `panic: ${decodeText(s)}`);
      p.value = box(s, T.string);
      return p;
    },
    // runtime error: の付かないパニック（値は error。sort.Slice の reflect: call of Swapper …）
    errorPanic: (ja, en) => {
      const p = new GoPanic('custom', ja, node?.loc, `panic: ${en}`);
      p.value = box({ __type__: 'GoError', msg: en }, ERROR_STRING);
      return p;
    },
  };
}

/** 値 v（型 t）のメソッド name を呼ぶ（fmt の String()・Error()）。なければ undefined */
export function* callMethodOf(v, t, name, rt, d, cd, loc) {
  const m = findMethod(t, name);
  if (m?.promoted) {
    if (m.type.params.length || m.type.results.length !== 1 || !isString(m.type.results[0])) return undefined;
    // nil のポインタ：本物の fmt は、メソッドの中のパニックを <nil> と書く（catchPanic）
    if (v === null && isPointer(t)) return '<nil>';
    const target = promotedTarget(v, t, m.promoted, loc);
    if (target.iv !== undefined) {
      if (target.iv === null) throw nilPanic(loc);
      return yield callMethodOf(target.iv.v, target.iv.t, name, rt, d, cd, loc);
    }
    if (target.method.native) return callPackage(target.method.native, [target.recv], pkgCtx({ loc }, rt, d, cd));
    return yield callFunction(target.method.decl, [], rt, d, cd, loc, { recv: target.recv });
  }
  if (!m || m.builtin) return m?.builtin ? v.msg : undefined;
  // パッケージの型のメソッド（*strconv.NumError の Error）
  if (m.native) return callPackage(m.native, [v], pkgCtx({ loc }, rt, d, cd));
  if (m.type.params.length || m.type.results.length !== 1 || !isString(m.type.results[0])) return undefined;
  let recv = v;
  if (!m.ptrRecv && isGoPtr(v)) { if (v === null) return '<nil>'; recv = copyValue(ptrLoad(v)); }
  return yield callFunction(m.decl, [], rt, d, cd, loc, { recv });
}

/** ユーザーの関数を呼ぶ（引数は準備した値） */
function stackOverflow(loc) {
  const p = new GoPanic('stack-overflow', '関数の呼び出しが深くなりすぎました（再帰が止まっていない可能性があります）', loc,
    'runtime: goroutine stack exceeds 1000000000-byte limit');
  p.fatal = true;
  return p;
}

export function* callFunction(fn, args, rt, depth, callDepth, loc, { recv, closureEnv, callNode, deferState } = {}) {
  if (callDepth + 1 > MAX_CALL_DEPTH) throw stackOverflow(loc);
  const frame = { name: fn.displayName ?? fn.id?.name, loc: loc || { line: 0, column: 0 }, args: null, callId: 0, varTypes: {}, globalTypes: rt.globalTypes };
  // 1 行で書いた関数（本体が func の行にある）。本物との比較（tests/tools/state-changes.js）で使う
  if (fn.body.body.length && fn.body.body[0].loc.line === fn.loc.line) frame.oneLine = true;
  const fenv = new GoScope(closureEnv ?? rt.global, 'function');
  fenv.frame = frame;
  const fnInfo = { sig: fn.sig, decl: fn, defers: [], resultVars: fn.resultVars, deferState };
  fenv.fn = fnInfo;
  if (fn.recv && fn.recv.name !== '_' && !fn.recv.unnamed) declareVar(fenv, fn.recv.name, fn.recvType, recv, rt);
  fn.params.forEach((p, i) => { if (p.name !== '_' && !p.unnamed) declareVar(fenv, p.name, fn.sig.params[i].type, args[i], rt); });
  (fn.resultVars ?? []).forEach((r) => { if (r && r.name !== '_') declareVar(fenv, r.name, r.type, zeroValue(r.type), rt); });
  rt.callCount += 1;
  frame.args = [...(fn.recv ? [recv] : []), ...args].map(a => cloneValue(a));
  frame.callId = rt.callCount;
  const recorder = rt.recorder;
  recorder.pushFrame(frame, fenv);
  let result, panic = null;
  try {
    try {
      result = yield evaluate(fn.body, fenv, rt, depth, callDepth + 1);
    } catch (e) {
      if (!(e instanceof GoPanic) || e.fatal) throw e;
      panic = e;
      // パニックの途中：このフレームには戻らない（本物は defer を呼んだ後、recover しても呼び出し元へ戻る）
      frame.panicking = true;
    }
    // defer を逆の順に呼ぶ（パニックの途中でも）
    const state = { panic, recovered: false };
    while (fnInfo.defers.length) {
      const dfr = fnInfo.defers.pop();
      // 走っているパニック（recover した defer が戻ると、それまでのパニックは終わる）
      const active = state.recovered ? null : state.panic;
      try {
        const tok = recorder.enter({ type: 'DeferredCall', loc: dfr.node.loc, end: dfr.node.end }, fenv, depth + 1, callDepth + 1);
        const p = { ...dfr.prepared };
        let r;
        if (p.kind === 'user') r = yield callFunction(p.fn, p.args, rt, depth + 2, callDepth + 1, dfr.node.loc, { recv: p.recv, closureEnv: p.closureEnv, deferState: state });
        else if (p.kind === 'builtin' && p.name === 'recover') r = doRecover(state);
        else r = yield invoke(p, fenv, rt, depth + 2, callDepth + 1);
        recorder.exit(tok, r);
      } catch (e) {
        if (!(e instanceof GoPanic) || e.fatal) throw e;
        if (active) chainPanic(e, active);
        state.panic = e;
        state.recovered = false;
      }
    }
    if (state.panic && !state.recovered) throw state.panic;
    if (state.recovered) {
      // recover した：名前の付いた戻り値（なければゼロ値）を返す
      return resultOf(fnInfo, fn.sig.results.map(r => r.type), scopeResults(fenv, fnInfo));
    }
  } finally {
    recorder.popFrame();
  }
  if (result instanceof ReturnSignal) {
    // 名前の付いた戻り値は、defer が書き換えたかもしれない
    if (fnInfo.resultVars?.some(Boolean) && fn.sig.results.length) return resultOf(fnInfo, fn.sig.results.map(r => r.type), scopeResults(fenv, fnInfo));
    return result.value;
  }
  return undefined;
}

/** 名前の付いた戻り値の今の値 */
function scopeResults(env, fn) {
  return (fn.resultVars ?? []).map(r => (r && r.name !== '_' ? scopeOf(r.name, env)?.bindings.get(r.name) : undefined));
}

function resultOf(fn, types, vals) {
  const out = types.map((t, i) => (vals[i] === undefined ? zeroValue(t) : vals[i]));
  if (out.length === 0) return undefined;
  return out.length === 1 ? out[0] : tuple(out);
}

function doRecover(state) {
  if (!state?.panic || state.recovered) return null;
  state.recovered = true;
  state.panic.recovered = true;
  return state.panic.value;
}

/**
 * defer の中で起きたパニック e に、その時に走っていたパニック prev をつなぐ（本物の _panic.link）。
 * 本物は終わるときに、古い順に `panic: …` を並べ、recover したものに ` [recovered]` を付ける。
 * 同じ値（インターフェースの値が同じ物）でもう一度 panic したときは、古い方を省き、recover していれば
 * ` [recovered, repanicked]` を付ける（runtime/panic.go の printpanics。Go 1.23 から）
 */
function chainPanic(e, prev) {
  // e がもうつながっていれば（defer の中の defer のパニック）、その一番古いものの先につなぐ
  let tail = e;
  while (tail.link) tail = tail.link;
  tail.link = prev;
  const chain = [];
  for (let p = e; p; p = p.link) chain.unshift(p);
  const lines = [];
  let signal = '';
  let repanicked = false;
  chain.forEach((p, i) => {
    const [first, ...rest] = (p.goSelf ?? p.go).split('\n');
    if (rest.length) signal = rest.join('\n');
    const next = chain[i + 1];
    if (next && next.value !== undefined && next.value === p.value) {
      repanicked = !!p.recovered;
      return;
    }
    const mark = repanicked ? ' [recovered, repanicked]' : (p.recovered && next ? ' [recovered]' : '');
    repanicked = false;
    lines.push(`${lines.length ? '\t' : ''}${first}${mark}`);
  });
  e.goSelf ??= e.go;
  e.go = lines.join('\n') + (signal ? `\n${signal}` : '');
  registerEnglish(e.message, `Runtime error${e.loc ? ` (line ${e.loc.line})` : ''}: ${e.go}`);
}

// ── 型の変換 ───────────────────────────────────────────────────────────────────

function conversion(v, from, to, node) {
  if (isIface(to)) return isIface(from) ? v : box(v, from);
  if (isInteger(to)) {
    if (isFloat(from)) {
      if (!Number.isFinite(v)) return wrapInt(-(2n ** 63n), to);
      const t = Math.trunc(v);
      return wrapInt(Number.isSafeInteger(t) ? t : BigInt(t), to);
    }
    if (isInteger(from)) return wrapInt(v, to);
  }
  if (isFloat(to) && (isInteger(from) || isFloat(from))) return floatResult(Number(v), to);
  if (isString(to)) {
    if (isInteger(from)) return runeToString(v);
    if (isSlice(from)) {
      const elems = sliceElems(v);
      return under(under(from).elem).bits === 8 ? elems.map(b => String.fromCharCode(b)).join('') : elems.map(r => runeToString(r)).join('');
    }
    return v;
  }
  if (isSlice(to) && isString(from)) {
    const et = under(to).elem;
    const elems = under(et).bits === 8 ? [...v].map(c => c.charCodeAt(0)) : stringRunes(v);
    // 容量は、本物がヒープに置くときと同じく、割り当ての大きさの区分に切り上げる（runtime.rawbyteslice・rawruneslice）。
    // 関数の外へ出ないスライスは、本物は 32 要素のスタックの領域を使う（エスケープ解析。ADR-002 の「本物と違う所」）
    // 定数の文字列の変換（[]byte("abc")）は、本物は長さちょうどの配列を作る
    const size = sizeof(et);
    const cap = elems.length && node.arguments[0].constValue === undefined ? Math.floor(roundupsize(elems.length * size, true) / size) : elems.length;
    const arr = backingArray(et, cap, null, node.loc);
    elems.forEach((x, i) => { arr[i] = x; });
    return makeSlice(to, arr, 0, elems.length, cap);
  }
  if (isSlice(to) && v !== null && isGoSlice(v)) return { ...v, __g: { type: to } };
  return copyValue(v);
}

// ── 組み込みの関数 ─────────────────────────────────────────────────────────────

function* builtinArgs(node, env, rt, d, cd) {
  const name = node.builtin;
  const out = [];
  for (const a of name === 'make' || name === 'new' ? node.arguments.slice(1) : node.arguments) out.push(yield value(a, env, rt, d, cd));
  return out;
}

function* builtin(p, env, rt, d, cd) {
  const { name, node, args } = p;
  switch (name) {
    case 'len': {
      const [v] = args;
      const t = node.arguments[0].gtype;
      if (isString(t)) return v.length;
      if (v === null) return 0;
      if (isPointer(t)) return ptrLoad(v).length;
      if (isGoSlice(v)) return v.len;
      if (isGoArray(v)) return v.length;
      if (isGoChan(v)) return v.buf.length;   // バッファに入っている値の数
      return v.items.length;   // map
    }
    case 'cap': {
      const [v] = args;
      if (v === null) return 0;
      if (isGoSlice(v)) return v.cap;
      if (isGoChan(v)) return v.cap;
      if (isGoPtr(v)) return ptrLoad(v).length;
      return v.length;
    }
    case 'append': return append(node, args, rt);
    case 'make': {
      const t = node.makeType;
      if (isMap(t)) return makeMap(t);
      if (isChan(t)) {
        const size = args.length ? Number(args[0]) : 0;
        if (size < 0) throw runtimePanic('other', 'チャネルのバッファの大きさが負の数です', 'makechan: size out of range', node.loc);
        return makeChan(t, size);
      }
      const len = Number(args[0]);
      const cap = args.length > 1 ? Number(args[1]) : len;
      if (len < 0) throw runtimePanic('other', 'make の長さが負の数です', 'makeslice: len out of range', node.loc);
      if (cap < len) throw runtimePanic('other', 'make の容量が長さより小さいです', 'makeslice: cap out of range', node.loc);
      return makeSlice(t, makeArrayFor(node, t, cap, rt), 0, len, cap);
    }
    case 'new': {
      const t = node.newType;
      if (isAggregate(t)) { const b = zeroValue(t); b.__g.heap = true; return ptrTo(b); }
      // 配列・構造体でない値の箱（new(int)）
      const cell = makeArray(arrayOf(t, 1));
      cell.__g.cell = true;
      return ptrTo(cell, 0);
    }
    case 'delete': mapDelete(args[0], args[1]); return undefined;
    case 'close': chanClose(args[0], rt, node.loc); return undefined;
    case 'copy': {
      const [dst, src] = args;
      if (dst === null) return 0;
      noteHeapWrite();
      if (typeof src === 'string') {
        const n = Math.min(dst.len, src.length);
        for (let i = 0; i < n; i++) dst.array[dst.offset + i] = src.charCodeAt(i);
        return n;
      }
      if (src === null) return 0;
      const n = Math.min(dst.len, src.len);
      const tmp = src.array.slice(src.offset, src.offset + n).map(copyValue);   // 重なっていても、写す前の値になる
      for (let i = 0; i < n; i++) storeElem(dst.array, dst.offset + i, tmp[i]);
      return n;
    }
    case 'panic': {
      const v = args[0];
      const text = yield panicText(v, rt, d, cd, node.loc);
      const pn = new GoPanic('custom', `panic が呼ばれました：${decodeText(text)}`, node.loc, `panic: ${decodeText(text)}`);
      pn.value = v;
      throw pn;
    }
    case 'recover': return doRecover(env.fn?.deferState);
    case 'print': case 'println': {
      const parts = args.map((a, i) => printText(a, node.arguments[i].gtype));
      rt.writeErr(name === 'println' ? `${parts.join(' ')}\n` : parts.join(''));
      return undefined;
    }
    case 'min': case 'max': {
      let r = args[0];
      for (const a of args.slice(1)) {
        if (typeof a === 'number' && Number.isNaN(a)) return a;
        if (name === 'min' ? a < r : a > r) r = a;
      }
      return r;
    }
    case 'clear': {
      const [v] = args;
      if (v === null) return undefined;
      noteHeapWrite();
      if (isGoSlice(v)) { for (let i = 0; i < v.len; i++) storeElem(v.array, v.offset + i, zeroValue(under(v.__g.type).elem)); }
      else { v.items.length = 0; v.index = new Map(); }
      return undefined;
    }
  }
  throw new GoCompileError(`組み込みの関数 ${name} はまだ対応していません`, node.loc, `built-in ${name} is not supported yet`);
}

const decodeText = (s) => new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)));

/** panic(v) の本物の書き方（文字列はそのまま・error は Error()・数はそのまま。Go 1.18 から） */
function* panicText(v, rt, d, cd, loc) {
  if (v === null) return 'panic called with nil argument (use runtime.PanicNilError)';
  if (!isGoIface(v)) return String(v);
  const t = v.t;
  if (v.v?.__type__ === 'GoError') return v.v.msg;
  const err = yield callMethodOf(v.v, t, 'Error', rt, d, cd, loc);
  if (err !== undefined) return err;
  // String() を持つ値は、それを使う（本物の printpanicval と同じ順）
  const str = yield callMethodOf(v.v, t, 'String', rt, d, cd, loc);
  if (str !== undefined) return str;
  const u = under(t);
  if (u.kind === 'basic') {
    let s = u.cls === 'string' ? v.v : u.cls === 'float' ? printText(v.v, t) : String(v.v);
    if (u.cls === 'string' && t.kind === 'named') s = `${typeString(t, true)}("${s}")`;
    else if (t.kind === 'named') s = `${typeString(t, true)}(${s})`;
    return s;
  }
  return `(${typeString(t, true)}) 0xc000012345`;
}

/** print・println の書き方（小数は、いちばん短い %g の形。Go 1.27 から） */
function printText(v, t) {
  // 小数は、本物のランタイム（runtime/print.go の printfloat64・printfloat32。Go 1.27）と同じく、いちばん短い %g の形（2.5・1e+21）
  if (isFloat(t)) return formatFloatV(v, under(t).bits, 'g', -1);
  if (v === null) return '0x0';
  return String(v);
}

/**
 * make([]T, len, cap) の元の配列（ADR-011）。main の中のエスケープしないスライスは、本物と同じくスタックに置く：
 * 大きさが定数なら 64 KB まで、変数なら容量が 32 バイトに収まるときだけ（そのとき本物は [K]T の配列を置き、容量は cap のまま。walk/builtin.go）
 */
function makeArrayFor(node, t, cap, rt) {
  const et = under(t).elem;
  if (node.stackArray && rt.optimize) {
    const size = sizeof(et);
    const constant = node.arguments.slice(1).every(a => a.constValue !== undefined);
    if (constant && cap * size <= MAX_IMPLICIT_STACK) return stackArray(et, cap);
    const K = Math.floor(STACK_BUF_BYTES / size);
    if (!constant && K > 0 && cap <= K) return stackArray(et, K);
  }
  return backingArray(et, cap, null, node.loc);
}

function append(node, args, rt) {
  const st = node.arguments[0].gtype;
  const et = under(st).elem;
  const s = args[0];
  let extra;
  if (node.spread) {
    const x = args[1];
    if (typeof x === 'string') extra = [...x].map(c => c.charCodeAt(0));
    else extra = x === null ? [] : sliceElems(x);
  } else {
    extra = args.slice(1).map((v, i) => conv(v, node.arguments[i + 1].gtype, et));
  }
  extra = extra.map(copyValue);
  const len = s?.len ?? 0, cap = s?.cap ?? 0;
  const newLen = len + extra.length;
  if (extra.length === 0) return s;
  if (s && newLen <= cap) {
    // 容量が足りる：同じ配列に書く（元のスライスと共有したまま）
    noteHeapWrite();
    for (let i = 0; i < extra.length; i++) storeElem(s.array, s.offset + len + i, extra[i]);
    return makeSlice(st, s.array, s.offset, newLen, cap);
  }
  // main の中のエスケープしないスライスの、最初の append の場所：本物は、元の長さが 0 で、足した後が入れ物（[K]T）に収まれば、
  // 関数の 1 回の呼び出しで 1 回だけ、スタックの入れ物を使う（容量は K。ssagen/ssa.go の append。ADR-011）
  if (node.stackBuf && rt.optimize && len === 0 && newLen <= node.stackBuf.K && !rt.stackBufUsed.has(node)) {
    rt.stackBufUsed.add(node);
    const arr = stackArray(et, node.stackBuf.K);
    for (let i = 0; i < extra.length; i++) arr[i] = extra[i];
    return makeSlice(st, arr, 0, newLen, node.stackBuf.K);
  }
  // 容量が足りない：新しい配列を作って写す（ここで元の配列との共有が切れる）
  const newCap = growCap(newLen, cap, et);
  const arr = backingArray(et, newCap, null, node.loc);
  for (let i = 0; i < len; i++) arr[i] = s.array[s.offset + i];
  for (let i = 0; i < extra.length; i++) arr[len + i] = extra[i];
  return makeSlice(st, arr, 0, newLen, newCap);
}

// ── for・switch ────────────────────────────────────────────────────────────────

/** ループの本体の結果を調べる：抜ける（'break'）・次へ（'next'）・外へ返す（シグナル） */
function loopControl(r, label) {
  if (r instanceof BreakSignal) return !r.label || r.label === label ? 'break' : r;
  if (r instanceof ContinueSignal) return !r.label || r.label === label ? 'next' : r;
  if (isSignal(r)) return r;
  return 'next';
}

function* forStmt(node, env, rt, d, cd) {
  const ev = (n, e) => evaluate(n, e, rt, d, cd);
  let fenv = new GoScope(env, 'block');
  if (node.init) yield ev(node.init, fenv);
  const perIter = node.init?.type === 'VariableDeclaration';
  for (;;) {
    if (node.test && !(yield value(node.test, fenv, rt, d, cd))) break;
    const r = loopControl(yield ev(node.body, fenv), node.labelName);
    if (r === 'break') break;
    if (r !== 'next') return r;
    if (perIter) {
      // 回ごとに新しい変数（Go 1.22）：前の回の値を写した新しいスコープで、更新の文から続ける
      const next = new GoScope(env, 'block');
      for (const [k, v] of fenv.bindings) next.define(k, v);
      fenv = next;
    }
    if (node.update) yield ev(node.update, fenv);
  }
  return undefined;
}

/** for … range：回ごとに、変数への代入を LoopBinding として記録する（「人」のステップが各回で止まる） */
function* rangeStmt(node, env, rt, d, cd) {
  const coll = yield value(node.right, env, rt, d, cd);
  const items = [];
  const kind = node.rangeKind;
  let get;
  switch (kind) {
    case 'int': {
      const n = Number(coll);
      get = (i) => (i < n ? [i, undefined] : null);
      break;
    }
    case 'slice': {
      const s = coll;
      const n = s?.len ?? 0;
      get = (i) => (i < n ? [i, s.array[s.offset + i]] : null);
      break;
    }
    case 'array': {
      const a = isGoPtr(coll) ? ptrLoad(coll) : (node.value ? copyValue(coll) : coll);
      get = (i) => (i < a.length ? [i, a[i]] : null);
      break;
    }
    case 'string': {
      const s = coll;
      let pos = 0;
      get = () => {
        if (pos >= s.length) return null;
        const [r, n] = decodeRune(s, pos);
        const at = pos;
        pos += n;
        return [at, r];
      };
      break;
    }
    case 'chan': get = null; break;
    case 'func': return yield rangeFunc(node, coll, env, rt, d, cd);
    case 'map': {
      const m = coll;
      const keys = m ? m.items.map(it => it.k) : [];
      let k = 0;
      get = () => {
        while (k < keys.length) {
          const key = keys[k++];
          const v = mapGet(m, key);
          if (v !== undefined) return [key, v];
        }
        return null;
      };
      break;
    }
  }
  void items;
  const binding = { type: 'LoopBinding', loc: node.left?.loc ?? node.loc, end: node.left?.end ?? null, range: node.left?.range };
  const etypes = [node.key?.gtype, node.value?.gtype];
  for (let i = 0; ; i++) {
    let it;
    if (kind === 'chan') {
      // 受け取るたびに待つことがある。閉じて空になったら終わる
      const r = yield chanRecv(coll, rt);
      it = r.ok ? [r.value, undefined] : null;
    } else it = get(i);
    if (!it) break;
    const ienv = new GoScope(env, 'block');
    if (node.left) {
      const tok = rt.recorder.enter(binding, ienv, d, cd);
      const vars = [node.key, node.value];
      for (let j = 0; j < vars.length; j++) {
        const v = vars[j];
        if (!v || it[j] === undefined) continue;
        const x = copyValue(it[j]);
        if (node.define) { if (v.name !== '_') declareVar(ienv, v.name, etypes[j], x, rt); }
        else if (!(v.type === 'Identifier' && v.name === '_')) (yield place(v, env, rt, d + 1, cd)).set(x);
      }
      rt.recorder.exit(tok, it[1] !== undefined && node.value ? it[1] : it[0]);
    }
    const r = loopControl(yield evaluate(node.body, ienv, rt, d, cd), node.labelName);
    if (r === 'break') break;
    if (r !== 'next') return r;
  }
  return undefined;
}

/**
 * range で回す関数（ADR-010 の 1）：イテレーター coll を、yield に当たる関数の値を引数にして呼ぶ。yield(v) のたびに、
 * ループの本体を新しいフレーム（本物と同じ名前 main-range1。変数は囲む関数のスコープを見る）で評価する。
 * 本体のふつうの終わり・continue は true、break は false を返す。return・外のループへの break／continue は false を返し、
 * イテレーターが戻った後に、囲む関数でその続きをする（シグナルを返す）。defer・return は囲む関数のもの（env.fn）
 */
function* rangeFunc(node, seq, env, rt, d, cd) {
  const binding = { type: 'LoopBinding', loc: node.left?.loc ?? node.loc, end: node.left?.end ?? null, range: node.left?.range };
  const ptypes = under(node.right.gtype).params.length ? under(under(node.right.gtype).params[0]).params : [];
  let pending;
  // 誤った使い方の検査（本物の rangefunc の状態と同じ）：ready → false を返した（done）／本体が panic した（panic）→ ループの後（exit）
  let state = 'ready';
  const misuse = (en, ja) => runtimePanic('other', ja, en, node.loc);
  const body = function* (args, _rt, d2, cd2) {
    if (state === 'done') throw misuse('range function continued iteration after function for loop body returned false',
      'ループの本体が false を返した（break などで終わった）後に、イテレーターがまた yield を呼びました（yield が false を返したら、イテレーターはすぐに return します）');
    if (state === 'panic') throw misuse('range function continued iteration after loop body panic',
      'ループの本体が panic した後に、イテレーターがまた yield を呼びました');
    if (state === 'exit') throw misuse('range function continued iteration after whole loop exit',
      'for 文のループが終わった後に、取っておいた yield を呼びました（yield はループの間だけ使えます）');
    const frame = { name: node.bodyName ?? 'range', loc: node.loc, args: args.map(a => cloneValue(a)), callId: 0, varTypes: {}, globalTypes: rt.globalTypes };
    const benv = new GoScope(env, 'function');
    benv.frame = frame;
    benv.fn = env.fn;
    rt.callCount += 1;
    frame.callId = rt.callCount;
    rt.recorder.pushFrame(frame, benv);
    let r;
    try {
      const ienv = new GoScope(benv, 'block');
      if (node.left) {
        const tok = rt.recorder.enter(binding, ienv, d2, cd2 + 1);
        const vars = [node.key, node.value];
        for (let j = 0; j < vars.length; j++) {
          const v = vars[j];
          if (!v || j >= args.length) continue;
          const x = copyValue(args[j]);
          if (node.define) { if (v.name !== '_') declareVar(ienv, v.name, ptypes[j], x, rt); }
          else if (!(v.type === 'Identifier' && v.name === '_')) (yield place(v, ienv, rt, d2 + 1, cd2 + 1)).set(x);
        }
        rt.recorder.exit(tok, args.length > 1 && node.value ? args[1] : args[0]);
      }
      r = loopControl(yield evaluate(node.body, ienv, rt, d2, cd2 + 1), node.labelName);
    } catch (e) {
      if (e instanceof GoPanic) state = 'panic';
      throw e;
    } finally {
      rt.recorder.popFrame();
    }
    if (r === 'next') return true;
    if (r !== 'break') pending = r;
    state = 'done';
    return false;
  };
  const yieldFn = { __type__: 'JSFunction', name: node.bodyName ?? 'range', params: ptypes.map((_, i) => `v${i}`), native: body };
  try {
    yield invoke(funcCall(seq, [yieldFn], node.right), env, rt, d, cd);
  } catch (e) {
    state = 'exit';
    throw e;
  }
  const was = state;
  state = 'exit';
  // 本体の panic をイテレーターが recover して、ふつうに戻った（panic がここまで来ていない）
  if (was === 'panic') throw misuse('range function recovered a loop body panic and did not resume panicking',
      'ループの本体の panic を、イテレーターが recover して止めてしまいました（イテレーターは本体の panic を止めずに、そのまま伝えます）');
  return pending;
}

function* switchStmt(node, env, rt, d, cd) {
  const senv = new GoScope(env, 'block');
  if (node.init) yield evaluate(node.init, senv, rt, d, cd);
  const ts = node.typeSwitch;
  const tag = ts ? yield value(ts.expression, senv, rt, d, cd) : node.discriminant ? yield value(node.discriminant, senv, rt, d, cd) : true;
  let idx = -1;
  for (let i = 0; i < node.cases.length && idx < 0; i++) {
    const c = node.cases[i];
    if (ts) {
      if (c.typeList.some(t => (t === null ? tag === null : tag !== null && dynamicTypeIs(tag, t)))) idx = i;
      continue;
    }
    for (const t of c.tests) {
      if (valuesEqual(yield value(t, senv, rt, d, cd), tag)) { idx = i; break; }
    }
  }
  if (idx < 0) idx = node.cases.findIndex(c => c.default);
  if (idx < 0) return undefined;
  for (let k = idx; k < node.cases.length; k++) {
    const c = node.cases[k];
    const cenv = new GoScope(senv, 'block');
    // 型 switch の変数：case の型が具体的な型なら中の値を写す。インターフェース・nil・複数の型・default なら x の値のまま
    if (ts?.binding) declareVar(cenv, ts.binding.name, c.bindType, isIface(c.bindType) ? tag : copyValue(tag.v), rt);
    // 当てはまった case（ラベルの位置）で止まる（JavaVisualizer の CaseMatch と同じ）
    rt.recorder.record({ type: 'CaseMatch', loc: c.head.loc, end: c.head.end }, cenv, d, cd, () => tag);
    let fell = false;
    for (const s of c.consequent) {
      const r = yield evaluate(s, cenv, rt, d, cd);
      if (r instanceof Fallthrough) { fell = true; break; }
      if (r instanceof BreakSignal && (!r.label || r.label === node.labelName)) return undefined;
      if (isSignal(r)) return r;
    }
    if (!fell) break;
  }
  return undefined;
}

// ── プログラム ─────────────────────────────────────────────────────────────────

/** AST の子をたどるときに飛ばすプロパティ（型・参照・位置） */
const SKIP = new Set(['loc', 'end', 'range', 'ref', 'gtype', 'sig', 'litType', 'assertType', 'typeList', 'bindType', 'staticType', 'convType', 'makeType', 'newType', 'method',
  'opType', 'cmpType', 'recvType', 'constValue', 'resultVars', 'head', 'closeLoc', 'bodyEnd']);

/** n の中の関数リテラルに名前を付ける（本物と同じく、関数 F の中は F.func1・F.func2、その中は F.func1.1） */
function nameClosures(n, prefix, counter, top, seen = new WeakSet()) {
  if (!n || typeof n !== 'object' || seen.has(n)) return;
  seen.add(n);   // 同じノードを 2 度数えない（VariableDeclaration の declarations[i].init と values[i] は同じノード）
  if (Array.isArray(n)) { for (const x of n) nameClosures(x, prefix, counter, top, seen); return; }
  if (n.type === 'FunctionExpression') {
    n.displayName = top ? `${prefix}.func${++counter.k}` : `${prefix}.${++counter.k}`;
    nameClosures(n.body, n.displayName, { k: 0, r: 0 }, false, seen);
    return;
  }
  // range で回す関数の本体（本物の main-range1）。番号は関数リテラルと別に数える。本体の中の関数リテラルは、
  // 本体が宣言した関数の直下なら main-range1.func1、そうでなければ main-range1-range1.1（本物と同じ）
  if (n.type === 'ForOfStatement' && n.rangeKind === 'func') {
    n.bodyName = `${prefix}-range${++counter.r}`;
    nameClosures(n.right, prefix, counter, top, seen);
    nameClosures(n.body, n.bodyName, { k: 0, r: 0 }, top === true ? 'range' : false, seen);
    return;
  }
  for (const key of Object.keys(n)) if (!SKIP.has(key)) nameClosures(n[key], prefix, counter, top, seen);
}

/** 関数・クロージャの表示の名前（本物のスタックトレースと同じく main・(*Point).Move・main.func1） */
export function nameFunctions(ast) {
  let initCount = 0;
  for (const d of ast.body.filter(x => x.type === 'FunctionDeclaration')) {
    // 総称型のメソッドは写し（(*Stack[int]).Push）だけが動く。宣言そのものは型引数のない名前（Delve と比べる名前）
    if (d.genericRecv) d.displayName = d.ptrRecv ? `(*${d.qualifiedName.replace('.', ').')}` : d.qualifiedName;
    else if (d.recv) d.displayName = d.ptrRecv ? `(*${d.recvType.elem.name}).${d.id.name}` : `${d.recvType.name}.${d.id.name}`;
    else if (d.id.name === 'init') d.displayName = `init.${initCount++}`;   // 本物と同じく init.0・init.1（書いた順）
    else d.displayName = d.id.name;
    nameClosures(d.body, d.displayName, { k: 0, r: 0 }, true);
    // 総称関数の写し（ADR-007）：名前は検査が付けた Max[int]。その中の関数リテラルは Max[int].func1
    for (const inst of d.instances ?? []) nameClosures(inst.body, inst.displayName, { k: 0, r: 0 }, true);
  }
  for (const d of ast.body.filter(x => x.type === 'VariableDeclaration')) nameClosures(d.values, 'glob', { k: 0, r: 0 }, true);
}

function* runProgram(node, env, rt, d, cd) {
  nameFunctions(node);
  for (const item of node.body) if (item.type === 'FunctionDeclaration' && !item.recv && item.id.name !== 'init') rt.functions.set(item.id.name, item);
  // パッケージの変数（main の前に、書いた順に初期化）
  for (const item of node.body) if (item.type === 'VariableDeclaration') yield evaluate(item, rt.global, rt, d, cd);
  // init 関数（変数の初期化の後、main の前に、書いた順に呼ぶ）
  for (const item of node.body) {
    if (item.type === 'FunctionDeclaration' && !item.recv && item.id.name === 'init') yield callFunction(item, [], rt, d, cd, item.loc);
  }
  const main = rt.functions.get('main');
  yield callFunction(main, [], rt, d, cd, main.loc);
  rt.exitCode = 0;
  return undefined;
}

export { GoBreak, GoContinue, isTuple, mapGet, norm, ptrLoad };
