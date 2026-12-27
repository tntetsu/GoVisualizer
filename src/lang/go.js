/**
 * lang/go.js — Go の言語プロファイル（JSVisualizer のフロントエンドに渡す）
 *
 * JSVisualizer の src/lang/index.js の LanguageProfile の形。値の持ち方は ADR-002（engine/values.js）。
 * メモリのビューのスライスは、ptr・len・cap の 3 マスと、元の配列への矢印・範囲の帯で描く（ADR-006。slice）。
 */
import { go } from '@codemirror/lang-go';
import { GoDebugger, ExecutionError } from '../engine/go-debugger.js';
import {
  isGoArray, isGoStruct, isGoSlice, isGoMap, isGoPtr, isGoIface, isGoFunc, isGoChan, decodeString, sliceElems,
} from '../engine/values.js';
import { typeString } from '../engine/types.js';
import { formatFloatV, quoteString } from '../engine/fmt.js';
import { messageToEnglish } from '../engine/messages-en.js';
import { localizeErrorMessage } from 'js-visualizer/src/utils/error-message.js';
import { getLang } from 'js-visualizer/src/i18n.js';

/*
 * int64 の大きな値は BigInt で持つ（ADR-002）。画面は、値が変わったかを JSON.stringify で比べ、JSON にできないと
 * 「変わった」とみなすので、BigInt を数の文字列として JSON にできるようにする（CppVisualizer と同じ）
 */
if (!Object.hasOwn(BigInt.prototype, 'toJSON')) {
  Object.defineProperty(BigInt.prototype, 'toJSON', { value() { return `${this}n`; }, writable: true, configurable: true });
}

/** エラーの表示欄の文字列を表示言語に合わせる（JavaVisualizer の ADR-006 と同じ仕組み） */
export function localizeGoError(message, lang) {
  if (lang !== 'en') return message;
  return messageToEnglish(message) ?? localizeErrorMessage(message, lang);
}

const isTuple = (v) => v?.__type__ === 'GoTuple';
const isError = (v) => v?.__type__ === 'GoError';
const unbox = (v) => (isGoIface(v) ? v.v : v);

/**
 * *strconv.NumError を指すポインタなら、その Error() の文面（ほかは null）。
 * 変数・式のビューでは、errors.New の値と同じく error("文面") と見せる（中身の Func・Num・Err はメモリのビューで見える）
 */
function numErrorText(p) {
  if (p.key !== null || p.target?.__g?.type?.name !== 'strconv.NumError') return null;
  const { Func, Num, Err } = p.target.fields;
  return `strconv.${Func}: parsing ${quoteString(Num)}: ${isError(Err?.v) ? Err.v.msg : '?'}`;
}

/** Go の文字列（バイトの列）の書き方："abc"（表示できない文字はエスケープ） */
function quote(s) {
  return JSON.stringify(decodeString(s));
}

/** ポインタの書き方（変数・式のビュー）：変数を指すなら &x、箱を指すなら &Point{…}・&[2] */
function pointerText(p) {
  if (p.scope) return `&${p.name}`;
  const t = p.target?.__g?.type;
  if (p.key === null) return `&${t ? typeString(t) : ''}{…}`;
  return isGoStruct(p.target) ? `&.${p.key}` : `&[${p.key}]`;
}

/** メモリのビューのチャネルの箱のマスに書く文字（引用符なしで書く。空いたマス・待っているゴルーチン） */
const note = (text) => ({ __type__: 'GoNote', text });
const isNote = (v) => v?.__type__ === 'GoNote';
const goroutines = (ids) => note(ids.map(id => `goroutine ${id}`).join(', '));

/**
 * container/list の箱のマス（ADR-015）：要素は list（入っているリストへの矢印）を、List の中の番兵 root は list・Value も描かない
 * （中身は本物と同じ形のまま。画面に出すマスを選ぶだけ。画面は箱を同じ物かで見分けるので、写しは作らない）。
 * 番兵は、list が nil で next が nil でない Element（つないだあとの番兵だけがこうなる。入っている要素は list を持ち、
 * 取り除いた要素は全部 nil）か、まだつないでいないゼロ値の List の root（List のマスを出したときに覚える）。ほかの型は null
 */
const listRoots = new WeakSet();
function listFields(v) {
  const name = v.__g?.type?.name;
  if (name === 'list.List') { listRoots.add(v.fields.root); return null; }
  if (name !== 'list.Element') return null;
  const sentinel = listRoots.has(v) || (v.fields.list === null && v.fields.next !== null);
  return Object.entries(v.fields).filter(([k]) => k !== 'list' && !(sentinel && k === 'Value'));
}

/** Go の値の見せ方（JSVisualizer の ValueModel） */
export const goValueModel = {
  kind(v) {
    v = unbox(v);
    if (v === undefined) return 'undefined';
    if (v === null) return 'none';
    switch (typeof v) {
      case 'boolean': return 'bool';
      case 'number': case 'bigint': return 'number';
      case 'string': return 'string';
    }
    if (isGoFunc(v)) return 'function';
    // 1 つの値（&x・(1, nil)・エラーの文・チャネル）。チャネルはメモリのビューでヒープの箱になる（onHeap・heapCells。ADR-009 の 4）
    if (isGoPtr(v) || isTuple(v) || isError(v) || isGoChan(v) || isNote(v)) return 'string';
    if (isGoSlice(v) || isGoArray(v)) return 'sequence';
    if (isGoMap(v)) return 'mapping';
    if (isGoStruct(v)) return 'object';
    return 'other';
  },
  numberValue: (v) => Number(unbox(v)),
  literal(v) {
    v = unbox(v);
    if (v === undefined) return '';
    if (v === null) return 'nil';
    if (typeof v === 'bigint') return v.toString();
    if (typeof v === 'number') return Number.isInteger(v) && !Object.is(v, -0) ? String(v) : formatFloatV(v);
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return quote(v);
    if (isGoPtr(v)) { const e = numErrorText(v); return e === null ? pointerText(v) : `error(${quote(e)})`; }
    if (isTuple(v)) return `(${v.values.map(x => goValueModel.literal(x)).join(', ')})`;
    if (isError(v)) return `error(${quote(v.msg)})`;
    if (isGoChan(v)) {
      // 閉じたか・待っているゴルーチンも書く（実行トレースなどで「変わった」と強調されたとき、何が変わったかが読める）
      const extra = [v.closed ? 'closed' : null, v.recvWait?.length ? `recv: ${goroutines(v.recvWait).text}` : null,
        v.sendWait?.length ? `send: ${goroutines(v.sendWait).text}` : null].filter(Boolean);
      return `${typeString(v.__g.type)} (len ${v.buf.length}, cap ${v.cap}${extra.map(x => `, ${x}`).join('')})`;
    }
    if (isNote(v)) return v.text;
    if (isGoFunc(v)) return v.name;
    return String(v);
  },
  entries(v) {
    v = unbox(v);
    if (isGoSlice(v)) return sliceElems(v).map((x, i) => [i, x]);
    if (isGoArray(v)) return v.map((x, i) => [i, x]);
    if (isGoStruct(v)) return listFields(v) ?? Object.entries(v.fields);
    if (isGoMap(v)) return v.items.map(it => [goValueModel.literal(it.k), it.v]);
    return [];
  },
  length(v) {
    v = unbox(v);
    if (isGoSlice(v)) return v.len;
    if (isGoArray(v)) return v.length;
    if (isGoStruct(v)) return (listFields(v) ?? Object.keys(v.fields)).length;
    if (isGoMap(v)) return v.items.length;
    return 0;
  },
  /** 箱の見出し。lang は表示言語（画面は渡さない。今の表示言語で書く） */
  label(v, lang = getLang()) {
    v = unbox(v);
    const t = v?.__g?.type;
    if (!t) return 'Object';
    if (isGoSlice(v)) return `${typeString(t)} (len ${v.len}, cap ${v.cap})`;
    if (isGoChan(v)) return goValueModel.literal(v);   // チャネルの箱の見出し：chan string (len 1, cap 3)
    if (v.__g.backing) return `${typeString(t)}${lang === 'en' ? ' (underlying array)' : '（元の配列）'}`;
    if (v.__g.cell) return `new(${typeString(t.elem)})`;
    return typeString(t);
  },
  shortLabel(v) {
    v = unbox(v);
    return v?.__g?.type ? typeString(v.__g.type) : 'Object';
  },
  brackets(v) {
    v = unbox(v);
    if (isGoSlice(v) || isGoArray(v)) return ['[', ']'];
    if (isGoMap(v)) return ['map[', ']'];
    if (isGoStruct(v)) return [`${typeString(v.__g.type)}{`, '}'];
    return ['{', '}'];
  },
  padMapping: false,
  // ── メモリ・オブジェクトのビュー（Cpp と同じ省略できる関数。Phase 1 でスライスの見せ方を足す） ──
  /** ポインタの指す先：{ target, key }（箱とその中のマス）か { variable, frame }（変数）。ポインタでなければ null */
  pointer(v) {
    v = unbox(v);
    if (!isGoPtr(v)) return null;
    if (v.scope) return { variable: v.name, frame: v.frameId };
    return { target: v.target, key: v.key };
  },
  /** 変数の配列・構造体（値として変数の中にある）は、フレームの中に描く。&T{…}・new・スライスの元の配列はヒープの側 */
  inFrame: (v) => (isGoArray(v) || isGoStruct(v)) && !v.__g.heap && !v.__g.backing && !v.__g.cell,
  /** 配列・構造体の中の配列・構造体は、別の箱にせず中に描く（Go では値として中にある） */
  embedded: (v) => isGoArray(v) || isGoStruct(v),
  /** 同じ箱か（トレースの時点ごとに値を複製するので、箱の番号で比べる） */
  sameArray: (a, b) => a?.__g?.id !== undefined && a.__g.id === b?.__g?.id,
  /**
   * スライスの中身：{ target（元の配列）, offset, len, cap }。スライスでなければ null。
   * メモリのビューは、要素の写しの箱を作らず、ptr・len・cap の 3 マスと元の配列への矢印・範囲の帯で描く（ADR-006）
   */
  slice(v) {
    v = unbox(v);
    if (!isGoSlice(v)) return null;
    return { target: v.array, offset: v.offset, len: v.len, cap: v.cap };
  },
  /**
   * フレームの中に描く、名前のない箱：フレームの変数のスライスが指す、スタックに置いた元の配列（ADR-011。本物は、エスケープしない
   * スライスの元の配列を関数のフレームに置く）。指すスライスがなくなったら描かない（論点 3）
   */
  frameBoxes(vars) {
    const out = [];
    for (const val of Object.values(vars ?? {})) {
      const v = unbox(val);
      if (isGoSlice(v) && v.array?.__g?.stack && !out.includes(v.array)) out.push(v.array);
    }
    return out;
  },
  heapOrder: (v) => v?.__g?.id ?? null,
  /** iter.Pull の next・stop の関数の値なら、そのコルーチン（流れ）の番号。メモリのビューが、止まっているコルーチンの箱へ矢印を引く（XR-027） */
  flowOf: (v) => (v?.__type__ === 'JSFunction' ? v.coroId ?? null : null),
  /** チャネルは、変数から矢印で指すヒープの箱（make で作ったチャネルは、本物でもヒープの hchan を指す） */
  onHeap: (v) => isGoChan(unbox(v)),
  /** チャネルの箱のマス：バッファ（空いたマスは空欄）、閉じたか、待っている受け手・送り手のゴルーチン（ADR-009 の 4） */
  heapCells(v) {
    v = unbox(v);
    if (!isGoChan(v)) return null;
    const cells = [];
    for (let i = 0; i < v.cap; i++) cells.push([i, i < v.buf.length ? v.buf[i] : note('')]);
    if (v.closed) cells.push(['closed', true]);
    if (v.recvWait?.length) cells.push(['recv', goroutines(v.recvWait)]);
    if (v.sendWait?.length) cells.push(['send', goroutines(v.sendWait)]);
    return cells;
  },
};

/**
 * Go の言語プロファイルを作る。
 * @param {Object<string, {label: string, code: string}>} samples
 * @param {{ groups?: {label: string, keys: string[]}[], defaultSample?: string }} [opts]
 */
export const createGoProfile = (samples, { groups, defaultSample } = {}) => ({
  id: 'go',
  name: 'Go',
  Debugger: GoDebugger,
  ExecutionError,
  editorExtension: () => go(),
  supportsInput: true,
  localizeError: localizeGoError,
  inputText: {
    ja: { label: '入力（fmt.Scan で読みます。空白や改行で区切ります）', placeholder: '例：\n3\n10 20 30' },
    en: { label: 'Input (read with fmt.Scan; separate values with spaces or new lines)', placeholder: 'e.g.\n3\n10 20 30' },
  },
  samples,
  sampleGroups: groups ?? [{ label: '─ Samples ─', keys: Object.keys(samples) }],
  defaultSample: defaultSample ?? Object.keys(samples)[0],
  // switch の当てはまった case（CaseMatch）・range の各回（LoopBinding）・defer の呼び出し（DeferredCall）でも行を作る
  traceRowTypes: {
    enter: ['ExpressionStatement', 'IfStatement', 'SwitchStatement', 'SelectStatement', 'BreakStatement', 'ContinueStatement'],
    exit:  ['VariableDeclaration', 'AssignmentExpression', 'UpdateExpression', 'ReturnStatement', 'CallExpression', 'CaseMatch', 'LoopBinding', 'DeferredCall', 'GoStatement'],
  },
  // 変数の宣言の型（コールスタック・メモリのビューで int x と表示する）。エンジンがフレームに持たせた表を引く
  varType: (name, frame, callStack) => (frame ? frame.varTypes?.[name] : callStack?.[0]?.globalTypes?.[name]) ?? null,
  globalScope: { hideEmpty: true },
  // 実行の流れ（ADR-008・ADR-009）：本物の Go の書き方（goroutine 1 が main）
  flowLabel: (f) => `goroutine ${f.id}`,
  // メモリのビューの STACK を、ゴルーチンごとの段にする（止まっているゴルーチン・コルーチンのスタックもその場に描く。台帳 XR-039）
  flowStacks: true,
  controlFlow: { switchCases: true },
  valueModel: goValueModel,
  // コード表示の色分け。先頭の 2 つは HTML エスケープの前に順に当てる。文字列を先にして、文字列の中の // をコメントにしない
  syntaxTokens: [
    { cls: 'tok-string',  re: /("(?:[^"\\\n]|\\.)*"|`[^`]*`|'(?:[^'\\\n]|\\.)*')/g },
    { cls: 'tok-comment', re: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g },
    { cls: 'tok-number',  re: /\b(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)\b/g },
    { cls: 'tok-keyword', re: /\b(break|case|chan|const|continue|default|defer|else|fallthrough|for|func|go|goto|if|import|interface|map|package|range|return|select|struct|switch|type|var|true|false|nil|iota)\b/g },
    { cls: 'tok-keyword', re: /\b(int|int8|int16|int32|int64|uint|uint8|uint16|uint32|uint64|float32|float64|string|bool|byte|rune|error|any)\b/g },
  ],
});
