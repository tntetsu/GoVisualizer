/**
 * state-changes.js — GoDebugger のトレースから、変数の状態の変化の列を作る（tests/line-state.test.js が使う）
 *
 * 本物の側（tests/tools/dlv-states.js。Delve）と同じ時点・同じ書き方にする。
 * 時点は CppVisualizer の tests/tools/state-changes.js と同じ：フレームの最初のイベント、同じフレームで行が変わった
 * 最初の enter のイベント、フレームを抜ける直前のイベント、呼んだ先から戻った最初のイベント。
 * 変化は「そのフレームで最後に記録した値」と比べる（ブロックを抜けて見えなくなった変数の値も覚えておく。Delve と同じ）。
 */
import {
  isGoArray, isGoStruct, isGoSlice, isGoMap, isGoPtr, isGoIface, isGoFunc, decodeString, sliceElems,
} from '../../src/engine/values.js';
import { floatRepr, withoutTypeArgs } from './dlv-states.js';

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

/** i（呼んだ先から戻った最初のイベント）のあと、同じフレームが別の行へ移る前に、同じ行から次の関数を呼ぶか */
function callsAgainOnLine(trace, i) {
  const ev = trace[i], depth = ev.callDepth, line = ev.loc.line, id = ev.callStack.at(-1)?.callId;
  for (let k = i + 1; k < trace.length; k++) {
    const t = trace[k];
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
  while (j >= 0 && trace[j].nodeType === 'CaseMatch') j--;
  const before = j >= 0 && trace[j].callStack.at(-1)?.callId === trace[i].callStack.at(-1)?.callId ? (trace[j].frameEnvs.at(-1) ?? {}) : {};
  return new Set(Object.keys(trace[i].frameEnvs.at(-1) ?? {}).filter(k => !(k in before)));
}

/** GoDebugger のトレースから、変数の状態の変化の列を作る */
export function stateChanges(trace) {
  const changes = [];
  const prev = new Map();      // callId → 最後に記録した値
  const lastLine = new Map();  // callId → 直前のイベントの行
  const returnedTo = new Set();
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
    const next = trace[i + 1];
    const first = !prev.has(key);
    const leaving = !next || next.callDepth < ev.callDepth;
    const newLine = ev.phase === 'enter' && lastLine.get(key) !== ev.loc.line;
    if (ev.phase === 'enter') lastLine.set(key, ev.loc.line);
    if (i > 0 && trace[i - 1].callDepth > ev.callDepth && !callsAgainOnLine(trace, i)) returnedTo.add(key);
    const returned = returnedTo.has(key);
    if (returned) returnedTo.delete(key);
    if (!(first || leaving || newLine || returned)) continue;
    const vars = ev.frameEnvs[ev.frameEnvs.length - 1] ?? {};
    const old = prev.get(key) ?? {};
    const cur = { ...old };
    const later = caseBindings(trace, i);
    for (const k of Object.keys(vars).sort()) {
      if (k === '_' || later.has(k)) continue;
      const s = srepr(vars[k]);
      if (old[k] !== s) changes.push(`${withoutTypeArgs(frame.name)}:${k}=${s}`);
      cur[k] = s;
    }
    prev.set(key, cur);
  }
  return changes;
}
