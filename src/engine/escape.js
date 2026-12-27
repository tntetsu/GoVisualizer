/**
 * escape.js — main の中のスライスの元の配列を、本物と同じくスタックに置くかを決める（ADR-011）
 *
 * 本物（Go 1.25 以降）は、エスケープしないスライスの元の配列をスタックに置く：
 * - append：変数ごとに 32 バイトの入れ物（[K]T、K = 32 / 要素の大きさ）。その変数の最初の append の場所で、元の長さが 0 で、
 *   足した後の長さが K 以下なら、新しい配列を作らずにこれを使う（関数の 1 回の呼び出しで 1 回だけ。ssagen/ssa.go の append）
 * - make・[]T{…}：元の配列そのものをスタックに置く（make の大きさが変数なら、容量が 32 バイト以下のときだけ。walk/builtin.go）
 *
 * 本物のエスケープの判定はまねない。main の中で宣言したスライスの変数が、下の「確実にエスケープしない使い方」だけで
 * 使われているときに限る（ほかの使い方が 1 つでもあれば、今までどおりヒープ）。main だけなのは、ほかの関数は
 * インライン展開で結果が変わるため（ADR-011 の規則 3）。
 *
 * 結果は構文木の印：append の呼び出しに stackBuf（{ K }）、make・スライスのリテラルに stackArray（true）。
 */
import { under } from './types.js';
import { sizeof } from './sizes.js';

/** 渡してもエスケープしないと、本物で確かめた標準の関数（最初の引数。ADR-011 の論点 1。足すときは実測してから） */
const NO_ESCAPE_PKG = new Set(['slices.Sort', 'slices.Clone', 'slices.IndexFunc', 'slices.ContainsFunc', 'slices.MaxFunc', 'slices.MinFunc',
  'sort.Ints', 'strings.Join']);
/** 渡したスライスを返すので、同じ変数に戻すときだけエスケープしない関数（s = slices.Insert(s, …)。go1.27.4 で実測） */
const SAME_SLICE_PKG = new Set(['slices.Insert', 'slices.Delete', 'slices.DeleteFunc', 'slices.Compact']);

/** 入れ物の大きさ（バイト。本物の -d=variablemakethreshold の既定） */
export const STACK_BUF_BYTES = 32;
/** 暗黙のスタックの変数の上限（バイト。本物の ir.MaxImplicitStackVarSize） */
export const MAX_IMPLICIT_STACK = 64 * 1024;

/** 構文木の子のノード（型の情報・参照はたどらない） */
const SKIP = new Set(['ref', 'loc', 'end', 'gtype', 'sig', 'method', 'litType', 'makeType', 'range', 'bodyEnd', 'constValue', 'outerFn', 'resultVars']);
function* children(n) {
  for (const [k, v] of Object.entries(n)) {
    if (SKIP.has(k) || !v || typeof v !== 'object') continue;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        const x = v[i];
        if (x && typeof x === 'object' && typeof x.type === 'string') yield [x, k, i];
        else if (x && typeof x === 'object' && x.value && typeof x.value.type === 'string') yield [x.value, k, i];   // リテラルの要素 { key, value }
      }
    } else if (typeof v.type === 'string') yield [v, k, -1];
  }
}

const isSliceType = (t) => under(t)?.kind === 'slice';
const sameVar = (n, v) => n?.type === 'Identifier' && n.ref === v;

/** 代入の文 a で、値の式 rhs を、変数 v に入れているか（s = x、s, t = x, y） */
function assignsTo(a, rhs, v) {
  if (a?.type !== 'AssignmentExpression' || a.operator !== '=') return false;
  if (a.left) return a.right === rhs && sameVar(a.left, v);
  const i = a.values?.indexOf(rhs) ?? -1;
  return i >= 0 && a.targets.length === a.values.length && sameVar(a.targets[i], v);
}

/**
 * main の本体を調べ、スタックに置く印を構文木に付ける
 * @param {object} ast  検査が済んだ構文木
 */
export function markStackSlices(ast) {
  const main = ast.body.find(d => d.type === 'FunctionDeclaration' && d.id?.name === 'main' && !d.recv);
  if (!main?.body) return;
  const isMainSlice = (v) => v?.kind === 'var' && !v.global && v.fnNode === main && isSliceType(v.type);
  const bad = new Set();       // エスケープするかもしれない変数
  const vars = new Set();      // 調べた変数
  const appends = new Map();   // 変数 → その変数の append の呼び出し（ソースの順）
  const inits = [];            // [変数, make・リテラルの式]（変数に直接入れるもの）

  const seen = new Set();
  const walk = (n, parent, key, idx, gp, inClosure) => {
    if (seen.has(n)) return;
    seen.add(n);
    if (n.type === 'Identifier' && isMainSlice(n.ref)) {
      vars.add(n.ref);
      if (inClosure || !okUse(n, parent, key, idx, gp)) bad.add(n.ref);
    }
    if (n.type === 'CallExpression' && n.callKind === 'builtin' && n.builtin === 'append' && !n.spread && isMainSlice(n.arguments[0]?.ref)) {
      const v = n.arguments[0].ref;
      if (!appends.has(v)) appends.set(v, []);
      appends.get(v).push(n);
    }
    if (n.type === 'VariableDeclaration') {
      n.declarations.forEach((d, i) => {
        const init = d.init ?? (n.declarations.length === n.values?.length ? n.values[i] : null);
        if (init && isMainSlice(d.id?.ref)) inits.push([d.id.ref, init]);
      });
    }
    if (n.type === 'AssignmentExpression' && n.operator === '=') {
      if (n.left && isMainSlice(n.left.ref)) inits.push([n.left.ref, n.right]);
      if (n.targets && n.targets.length === n.values?.length) n.targets.forEach((t, i) => { if (isMainSlice(t.ref)) inits.push([t.ref, n.values[i]]); });
    }
    const closure = inClosure || n.type === 'FunctionExpression';
    for (const [c, k, i] of children(n)) walk(c, n, k, i, parent, closure);
  };
  walk(main.body, null, null, -1, null, false);

  for (const v of vars) {
    if (bad.has(v)) continue;
    const size = sizeof(under(v.type).elem);
    // append の入れ物：その変数の、ソースの上で最初の append の場所だけ（本物の usedStatic）
    const first = appends.get(v)?.[0];
    if (first && size > 0 && size <= STACK_BUF_BYTES) first.stackBuf = { K: Math.floor(STACK_BUF_BYTES / size) };
    for (const [w, e] of inits) {
      if (w !== v) continue;
      if (e.type === 'CompositeLiteral' && under(e.litType)?.kind === 'slice' && size * e.litLen <= MAX_IMPLICIT_STACK) e.stackArray = true;
      if (e.type === 'CallExpression' && e.callKind === 'builtin' && e.builtin === 'make' && isSliceType(e.makeType) && size > 0) e.stackArray = true;
    }
  }
}

/**
 * 変数 v（Identifier n）の使い方が、確実にエスケープしないものか（ADR-011 の論点 1）。
 * parent は n の親、key・idx は親の中の位置、gp は親の親
 */
function okUse(n, parent, key, idx, gp) {
  const v = n.ref;
  if (!parent) return false;
  switch (parent.type) {
    case 'VariableDeclarator': return key === 'id';                      // 宣言
    case 'RangeVars': return true;                                        // for k, s = range …（書き込み）
    case 'ForOfStatement': return key === 'right' || key === 'key' || key === 'value';   // for … range s
    case 'AssignmentExpression':
      return parent.operator === '=' && (key === 'left' || key === 'targets');   // s = …（書き込み）
    case 'CallExpression': {
      if (key !== 'arguments') return false;
      if (parent.callKind === 'builtin') {
        switch (parent.builtin) {
          case 'len': case 'cap': case 'copy': return true;
          // s = append(s, …)。append(x, s...) は要素を写すだけ
          case 'append': return idx === 0 ? assignsTo(gp, parent, v) : idx === 1 && parent.spread;
          default: return false;
        }
      }
      if (parent.callKind !== 'pkg') return false;
      // 要素を写すだけの引数：slices.Concat(a, b) のどれでも・slices.Insert(s, i, v...) の v
      if (parent.pkgFunc === 'slices.Concat') return !parent.spread;
      if (parent.pkgFunc === 'slices.Insert' && idx === 2) return parent.spread;
      if (idx === 0 && SAME_SLICE_PKG.has(parent.pkgFunc)) return assignsTo(gp, parent, v);
      return idx === 0 && NO_ESCAPE_PKG.has(parent.pkgFunc);
    }
    case 'MemberExpression':
      // s[i] の読み書き（&s[i]・s[i][a:b]・s[i].f は入れない）
      return key === 'object' && parent.computed && !(gp?.type === 'UnaryExpression' && gp.operator === '&')
        && !(gp?.type === 'SliceExpression' && gp.object === parent) && !(gp?.type === 'MemberExpression' && !gp.computed && gp.object === parent);
    case 'SliceExpression':
      return key === 'object' && assignsTo(gp, parent, v);              // s = s[i:j]
    default:
      return false;
  }
}
