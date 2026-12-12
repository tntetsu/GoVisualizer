/**
 * state-changes.js — GoDebugger のトレースから、変数の状態の変化の列を作る（tests/line-state.test.js が使う）
 *
 * 本物の側（tests/tools/dlv-states.js。Delve）と同じ時点・同じ書き方にする。
 * 時点は CppVisualizer の tests/tools/state-changes.js と同じ：フレームの最初のイベント、同じフレームで行が変わった
 * 最初の enter のイベント、フレームを抜ける直前のイベント、呼んだ先から戻った最初のイベント。
 * 変化は「そのフレームで最後に記録した値」と比べる（ブロックを抜けて見えなくなった変数の値も覚えておく。Delve と同じ）。
 * ゴルーチンがあれば、流れ（イベントの flow）ごとに列を分け、dlv-states.js の joinFlows で 1 つの列にする（P7-006）。
 * 「次のイベント」「前のイベント」は、同じ流れのイベントで見る（間にほかの流れのイベントが挟まる）。
 */

/** イベントの流れの番号（流れが 1 つの間は flow がない。最初の流れが main） */
const flowOf = (ev) => ev.flow ?? 1;
import {
  isGoArray, isGoStruct, isGoSlice, isGoMap, isGoPtr, isGoIface, isGoFunc, decodeString, sliceElems,
} from '../../src/engine/values.js';
import { floatRepr, withoutTypeArgs, joinFlows, maskShared } from './dlv-states.js';

/** dlv-states.js の dlvRepr と同じ書き方 */
export function srepr(v, depth = 0) {
  if (v === null || v === undefined) return 'nil';
  if (depth >= 3) return '…';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') return Number.isInteger(v) && !Object.is(v, -0) ? String(v) : floatRepr(v);
  if (typeof v === 'string') return JSON.stringify(decodeString(v));
  if (isGoIface(v)) {
    if (v.v === null) return 'nil';
    if (v.v?.__type__ === 'GoError') {
      // errors.New の値（本物は *errors.errorString）。ランタイムのエラーは runtime.errorString（文字列）・runtime.boundsError（構造体）
      const raw = v.v.raw;
      if (typeof raw === 'string') return JSON.stringify(raw);
      if (raw) return `{x=${raw.x}, y=${raw.y}, …}`;
      return '<ptr>';
    }
    return srepr(v.v, depth);
  }
  if (isGoPtr(v)) return '<ptr>';
  if (isGoFunc(v)) return '<func>';
  if (isGoSlice(v)) return `${v.len}/${v.cap}[${sliceElems(v).slice(0, 200).map(x => srepr(x, depth + 1)).join(', ')}]`;
  if (isGoArray(v)) return `[${v.slice(0, 200).map(x => srepr(x, depth + 1)).join(', ')}]`;
  if (isGoStruct(v)) return `{${Object.keys(v.fields).map(k => `${k}=${srepr(v.fields[k], depth + 1)}`).join(', ')}}`;
  if (isGoMap(v)) return `map{${v.items.map(it => `${srepr(it.k, depth + 1)}: ${srepr(it.v, depth + 1)}`).sort().join(', ')}}`;
  if (v?.__type__ === 'GoChan') return `chan ${v.buf.length}/${v.cap}`;   // dlv-states.js と同じ形（P7-001）
  if (v?.__type__ === 'GoError') return '<ptr>';
  return String(v);
}

/**
 * i（呼んだ先から戻った最初のイベント）の前の before（同じ流れの、呼んだ先の最後のイベント）の呼んだ先のフレームを、パッケージの関数（errors.As・sort.Slice など）が呼んだか。
 * フレームの loc は呼び出しの式の位置で、その位置の呼ばれる側の式の値が組み込み（builtin）の関数なら、パッケージの関数の中から呼ばれた。
 * 本物（Delve）は、パッケージの関数の中から stepOut で戻った同じ行の途中で止まり、そこで変化を記録する（同じ行から次に呼ぶ関数があっても。
 * 題材 86：errors.As が呼んだ As のあと、fmt.Println が呼ぶ Error より先に nf の変化）
 */
function calledByPackage(trace, i, before, depth) {
  const callee = before.callStack[depth];
  if (!callee?.loc) return false;
  for (let k = i - 1; k >= 0; k--) {
    const t = trace[k];
    if (t.callStack.length < depth) return false;
    if (t.callStack.length !== depth || t.phase !== 'exit') continue;
    if (t.loc.line === callee.loc.line && t.loc.column === callee.loc.column && t.value?.__type__ === 'JSFunction') return t.value.builtin === true;
  }
  return false;
}

/** i（呼んだ先から戻った最初のイベント）のあと、同じフレームが別の行へ移る前に、同じ行から次の関数を呼ぶか */
function callsAgainOnLine(trace, i) {
  const ev = trace[i], depth = ev.callDepth, line = ev.loc.line, id = ev.callStack.at(-1)?.callId;
  for (let k = i + 1; k < trace.length; k++) {
    const t = trace[k];
    if (flowOf(t) !== flowOf(ev)) continue;
    if (t.callDepth < depth) return false;
    if (t.callDepth > depth) return t.callStack[depth]?.loc?.line === line;
    if (t.callStack.at(-1)?.callId !== id) return false;
    if (t.phase === 'enter' && t.loc.line !== line) return false;
  }
  return false;
}

/**
 * i が型 switch の当てはまった case（CaseMatch）なら、その case が宣言した変数（switch v := x.(type) の v）の名前。
 * エンジンは case の行で v を見せるが、本物の v の有効範囲は case の中の文からで、Delve は case の行では読まない（P2-018）。
 * case の行で記録すると、switch の初期化の文の変数（switch y := a; t := y.(type) の y）と同じ停止に並び、名前の順で
 * t・y となって、Delve の y（switch の行）→ t（case の中の最初の行）と食い違った。case の行では記録せず、次の停止に回す
 * （case の中に文がなければ、v は見えなくなって記録されない。Delve も読まない）
 */
function caseBindings(trace, i) {
  if (trace[i].nodeType !== 'CaseMatch') return new Set();
  let j = i - 1;
  while (j >= 0 && (trace[j].nodeType === 'CaseMatch' || flowOf(trace[j]) !== flowOf(trace[i]))) j--;
  const before = j >= 0 && trace[j].callStack.at(-1)?.callId === trace[i].callStack.at(-1)?.callId ? (trace[j].frameEnvs.at(-1) ?? {}) : {};
  return new Set(Object.keys(trace[i].frameEnvs.at(-1) ?? {}).filter(k => !(k in before)));
}

/** GoDebugger のトレースから、変数の状態の変化の列を作る（goroutines：go 文を使うプログラムか。joinFlows） */
export function stateChanges(trace, goroutines = trace.some(ev => ev.flow !== undefined)) {
  const lists = new Map();     // 流れ → 変化の列（作られた順。main が最初）
  const prev = new Map();      // callId → 最後に記録した値
  const lastLine = new Map();  // callId → 直前のイベントの行
  const returnedTo = new Set();
  // 同じ流れの次・前のイベント
  const nextSame = new Array(trace.length).fill(null), prevSame = new Array(trace.length).fill(null);
  const lastOfFlow = new Map();
  for (let i = 0; i < trace.length; i++) {
    const f = flowOf(trace[i]);
    if (lastOfFlow.has(f)) { const p = lastOfFlow.get(f); nextSame[p] = trace[i]; prevSame[i] = trace[p]; }
    lastOfFlow.set(f, i);
  }
  let started = false;
  for (let i = 0; i < trace.length; i++) {
    const ev = trace[i];
    if (ev.callDepth === 0 || !ev.callStack.length) continue;   // 関数の外（パッケージの変数の初期化）
    if (!started && ev.callStack[0].name !== 'main') continue;
    started = true;
    const frame = ev.callStack[ev.callStack.length - 1];
    // パニックの途中のフレーム（defer を呼んでいる所）：本物はこのフレームでは止まらない
    if (frame.panicking) continue;
    // 1 行で書いた関数：本物の止まり方が呼び方で変わるので比べない（dlv-states.js）
    if (frame.oneLine) continue;
    const key = frame.callId;
    const next = nextSame[i], before = prevSame[i];
    const first = !prev.has(key);
    const leaving = !next || next.callDepth < ev.callDepth;
    const newLine = ev.phase === 'enter' && lastLine.get(key) !== ev.loc.line;
    if (ev.phase === 'enter') lastLine.set(key, ev.loc.line);
    if (before && before.callDepth > ev.callDepth && (!callsAgainOnLine(trace, i) || calledByPackage(trace, i, before, ev.callStack.length))) returnedTo.add(key);
    const returned = returnedTo.has(key);
    if (returned) returnedTo.delete(key);
    if (!(first || leaving || newLine || returned)) continue;
    const vars = ev.frameEnvs[ev.frameEnvs.length - 1] ?? {};
    const old = prev.get(key) ?? {};
    const cur = { ...old };
    const later = caseBindings(trace, i);
    const f = flowOf(ev);
    if (!lists.has(1)) lists.set(1, []);
    if (!lists.has(f)) lists.set(f, []);
    for (const k of Object.keys(vars).sort()) {
      if (k === '_' || later.has(k)) continue;
      const s = maskShared(srepr(vars[k]), goroutines);
      if (old[k] !== s) lists.get(f).push(`${withoutTypeArgs(frame.name)}:${k}=${s}`);
      cur[k] = s;
    }
    prev.set(key, cur);
  }
  return joinFlows([...lists.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l));
}
