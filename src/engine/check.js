/**
 * check.js — Go の型の検査（コンパイルエラー。ADR-003）
 *
 * AST に型を付ける：式の node.gtype（型）・node.constValue（定数の値。評価器はこれを返す）・node.box（インターフェースに
 * 入れる値）、名前の node.ref（何を指すか）、呼び出しの node.callKind など。評価器はこれを使う。
 *
 * エラーは、本物の go build と同じ文面（英語）と、初学者向けの日本語の説明を対にする。本物はエラーを位置の順に並べて
 * 出すので、文ごとに集めてから、いちばん前のものを投げる（行と文面を本物と比べる。tests/compile-errors.test.js）。
 *
 * 定数の値：検査の中では、整数は BigInt、小数は number、文字列はバイトの列、bool は boolean で持つ。型が決まったら
 * 評価器の値の形（values.js）に直して node.constValue に置く。
 */
import {
  T, U, GoType, ANY, ERROR, ERROR_STRING, under, isUntyped, defaultType, identical, comparable, typeString, intRange,
  isInteger, isFloat, isNumeric, isString, isBoolean, isIface, isPointer, isStruct, isArray, isSlice, isMap, isFunc,
  isNillable, isChan, chanOf, arrayOf, sliceOf, mapOf, pointerTo, structOf, funcOf, ifaceOf, tupleOf, named, lookupMember, missingMethod,
} from './types.js';
import { norm, encodeString } from './values.js';
import { Rat, isRat } from './rat.js';
import { GoCompileError, GoUnsupportedError, unsupportedSplit } from './errors.js';
import { markStackSlices } from './escape.js';
import { PACKAGES, CMP_ORDERED, RAND_INTTYPE } from './packages.js';
import { STD_MEMBERS, STD_METHODS } from './std-names.js';

// ── スコープ ───────────────────────────────────────────────────────────────────

class Env {
  constructor(parent = null, kind = 'block') {
    this.names = new Map();
    this.parent = parent;
    this.kind = kind;
    this.fn = parent?.fn ?? null;
  }
  lookup(name) {
    for (let e = this; e; e = e.parent) if (e.names.has(name)) return e.names.get(name);
    return null;
  }
}

/** パッケージの型（strings.Builder）の小文字で始まるフィールドか（パッケージの外からは使えない）。t はポインタでもよい */
/** import したパッケージの名前（パスの最後の要素。math/rand/v2 のように最後が v2・v3 … なら、その 1 つ前の rand） */
function pkgName(path) {
  const parts = path.split('/');
  const last = parts.at(-1);
  return parts.length > 1 && /^v[2-9]\d*$/.test(last) ? parts.at(-2) : last;
}

function unexportedPkgField(t, name) {
  const s = isPointer(t) ? under(t).elem : t;
  return s.kind === 'named' && s.name.includes('.') && !/^\p{Lu}/u.test(name);
}

const BUILTIN_NAMES = ['len', 'cap', 'append', 'make', 'new', 'delete', 'copy', 'panic', 'recover', 'print', 'println', 'min', 'max', 'clear', 'close'];

/** comparable：== で比べられる型の集まり（型パラメータの制約にだけ書ける。ADR-007） */
const COMPARABLE = named('comparable', Object.assign(ifaceOf([]), { comparable: true }));
COMPARABLE.predeclared = true;

/** 制約にだけ書けるインターフェースか（型の和・comparable を含む） */
function isConstraintIface(t) {
  const u = t && under(t);
  return u?.kind === 'iface' && !!(u.terms || u.comparable);
}

/** 制約に書いた型：インターフェースでない型（[T int8]）は、その型だけを持つインターフェース（interface{ int8 }）と同じ */
function asConstraint(t) {
  if (under(t)?.kind === 'iface') return t;
  const k = ifaceOf([]);
  k.terms = [{ tilde: false, type: t }];
  return k;
}

/** 型の和の書き方（~int | ~float64） */
function termsString(terms) {
  return terms.map(tm => (tm.tilde ? '~' : '') + typeString(tm.type)).join(' | ');
}

function universe() {
  const u = new Env(null, 'universe');
  for (const [name, t] of Object.entries({
    int: T.int, int8: T.int8, int16: T.int16, int32: T.int32, int64: T.int64, uint: T.uint, uint8: T.uint8, uint16: T.uint16,
    uint32: T.uint32, uint64: T.uint64, uintptr: T.uintptr, float32: T.float32, float64: T.float64, string: T.string,
    bool: T.bool, byte: T.byte, rune: T.rune, error: ERROR, any: ANY,
  })) u.names.set(name, { kind: 'type', name, type: t });
  u.names.set('true', { kind: 'const', name: 'true', type: U.bool, val: true });
  u.names.set('false', { kind: 'const', name: 'false', type: U.bool, val: false });
  u.names.set('nil', { kind: 'nil', name: 'nil' });
  u.names.set('iota', { kind: 'iota', name: 'iota' });
  for (const b of BUILTIN_NAMES) u.names.set(b, { kind: 'builtin', name: b });
  u.names.set('comparable', { kind: 'type', name: 'comparable', type: COMPARABLE });
  for (const c of ['complex64', 'complex128']) u.names.set(c, { kind: 'type', name: c, type: null, unsupported: true });
  // 複素数の組み込みの関数：本物にある名前なので「ない」と言わず「まだ対応していません」（ADR-012 の追記）
  for (const b of ['complex', 'real', 'imag']) u.names.set(b, { kind: 'builtin', name: b, unsupported: true });
  return u;
}

// ── 式の文字列（本物のエラーの文面と同じ書き方） ─────────────────────────────────

export function exprString(n) {
  if (!n) return '';
  const s = exprString;
  let out;
  switch (n.type) {
    case 'Identifier': out = n.name; break;
    case 'Literal': out = n.raw; break;
    case 'BinaryExpression': case 'LogicalExpression': case 'AssignmentExpression': out = `${s(n.left)} ${n.operator} ${s(n.right)}`; break;
    case 'UnaryExpression': out = `${n.operator}${s(n.argument)}`; break;
    case 'CallExpression': out = `${s(n.callee)}(${n.arguments.map(s).join(', ')}${n.spread ? '...' : ''})`; break;
    case 'MemberExpression': out = n.computed ? `${s(n.object)}[${s(n.property)}]` : `${s(n.object)}.${n.property.name}`; break;
    case 'SliceExpression': out = `${s(n.object)}[${s(n.low)}:${s(n.high)}${n.full ? `:${s(n.max)}` : ''}]`; break;
    case 'TypeAssertion': out = `${s(n.expression)}.(${typeExprString(n.typeExpr)})`; break;
    case 'CompositeLiteral': out = `${n.typeExpr ? typeExprString(n.typeExpr) : ''}{${n.elements.length ? '…' : ''}}`; break;
    case 'FunctionExpression': out = `func${signatureString(n.params, n.results)} ${n.body.body.length ? '{…}' : '{}'}`; break;
    case 'TypeExpr': out = typeExprString(n); break;
    default: out = '?';
  }
  return n.paren ? `(${out})` : out;
}

/** 書いたとおりの引数の並び（func(a, b int) int。同じ型にまとめた名前は、まとめたまま書く） */
function signatureString(params, results) {
  const list = (ps) => {
    const groups = [];
    for (const p of ps) {
      const g = groups[groups.length - 1];
      if (g && g.typeExpr === p.typeExpr && p.name && !p.unnamed) g.names.push(p.name);
      else groups.push({ typeExpr: p.typeExpr, names: p.name && !p.unnamed ? [p.name] : [], variadic: p.variadic });
    }
    return groups.map(g => (g.names.length ? `${g.names.join(', ')} ` : '') + (g.variadic ? '...' : '') + typeExprString(g.typeExpr)).join(', ');
  };
  const rs = results.length === 0 ? '' : results.length === 1 && !results[0].name ? ` ${typeExprString(results[0].typeExpr)}` : ` (${list(results)})`;
  return `(${list(params)})${rs}`;
}

function typeExprString(te) {
  if (!te) return '';
  switch (te.kind) {
    case 'name': case 'qualified': return te.name;
    case 'inst': return `${te.name}[${te.args.map(typeExprString).join(', ')}]`;
    case 'pointer': return `*${typeExprString(te.elem)}`;
    case 'slice': return `[]${typeExprString(te.elem)}`;
    case 'array': return `[${te.len ? exprString(te.len) : '...'}]${typeExprString(te.elem)}`;
    case 'map': return `map[${typeExprString(te.key)}]${typeExprString(te.elem)}`;
    case 'chan': return `${te.dir === 'recv' ? '<-chan' : te.dir === 'send' ? 'chan<-' : 'chan'} ${te.dir === 'both' && te.elem.kind === 'chan' && te.elem.dir === 'recv' ? `(${typeExprString(te.elem)})` : typeExprString(te.elem)}`;
    case 'struct': return 'struct{…}';
    case 'func': return `func${signatureString(te.params, te.results)}`;
    case 'iface': return 'interface{…}';
  }
  return '?';
}

/** 定数の値の書き方（エラーの文面の constant 300） */
function constString(v, t) {
  if (isRat(v)) return v.toString();
  if (typeof v === 'string') return JSON.stringify(new TextDecoder().decode(Uint8Array.from(v, c => c.charCodeAt(0))));
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 1e21 ? String(v) : String(v);
  if (isUntyped(t) && t === U.rune) return String(v);
  return String(v);
}

/** 型の種類の言葉（variable of struct type P。名前を付けた型のうち、本物が種類を書くもの） */
function typeDesc(t) {
  // 本物（types2 の operand）は、名前の付いた型と別名（any・error を含む）に中身の種類を添える：
  // interface type any・interface type error・struct type P・int type MyInt
  if (t === ANY) return 'interface type any';
  if (t?.typeParam) return `type ${t.name} constrained by ${typeString(t.typeParam.constraint)}`;
  if (t?.kind === 'named' && t.underlying) {
    const u = t.underlying;
    const k = { struct: 'struct', iface: 'interface', slice: 'slice', map: 'map', pointer: 'pointer', func: 'func', array: 'array', chan: 'chan' }[u.kind]
      ?? (u.kind === 'basic' ? typeString(u) : null);
    if (k) return `${k} type ${typeString(t)}`;
  }
  return `type ${typeString(t)}`;
}

// ── 検査 ───────────────────────────────────────────────────────────────────────

class Checker {
  constructor(ast) {
    this.ast = ast;
    this.errors = [];
    this.pendingBodies = [];
    this.pendingMapKeys = [];     // 中身がまだ決まっていない型をキーにした map（{ k, node }。決まってから比べられるかを調べる）
    this.deferMapKeys = false;
    this.resolving = new Map();   // いま中身を決めている型の名前 → 宣言の名前（互いに埋め込み合うインターフェースを見つける）
    this.universe = universe();
    this.pkg = new Env(this.universe, 'package');
    this.imports = new Map();   // 名前 → { path, used, node }
    this.funcEnvs = [];         // 関数の中の変数（使われていないものを知らせる）
  }

  /** エラーを作る（日本語・本物の文面） */
  error(ja, node, go) {
    return new GoCompileError(ja, node?.loc ?? { line: 0, column: 0 }, go);
  }

  /** エラーを記録して先へ進む（本物は位置の順に並べて出す） */
  report(e) {
    if (!(e instanceof GoCompileError) && !(e instanceof GoUnsupportedError)) throw e;
    this.errors.push(e);
  }

  /**
   * 文などを 1 つ検査し、エラーなら記録して続ける。
   * node を渡すと、誤りで途中で止まったとき、その中の「パッケージ.名前」の import を使ったことにする
   * （本物の types2 も、誤りのあとの式を調べて使ったことにする。同じ文の import を「使っていない」と先に言わない。P2-014）
   */
  guard(fn, node = null, env = null) {
    try { fn(); } catch (e) {
      if (node) this.useImports(node, env);
      this.report(e);
    }
  }

  /** node の中のセレクタ（str.ToLower）・型（str.Builder）の import と、読んだ変数を使ったことにする。名前だけの str は数えない（本物と同じ） */
  useImports(node, env) {
    const seen = new Set();
    let lhs = null;
    const use = name => {
      if (env?.lookup(name)) return;   // ローカルの変数などが同じ名前を隠している
      const imp = this.imports.get(name);
      if (imp) imp.used = true;
    };
    const walk = n => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'MemberExpression' && !n.computed && n.object?.type === 'Identifier') use(n.object.name);
      if (n.type === 'TypeExpr' && n.kind === 'qualified') use(n.name.split('.')[0]);
      // 誤りの文の中で読んだ変数も、使ったことにする（fmt.Sscan("3", &n) の n。本物も、誤りのあとの式を調べて数える）。代入の左の名前だけは数えない
      if (n.type === 'Identifier' && n !== lhs) { const v = env?.lookup(n.name); if (v?.kind === 'var') v.used = true; }
      if (n.type === 'AssignmentExpression' && n.left?.type === 'Identifier') lhs = n.left;
      for (const [k, v] of Object.entries(n)) if (k !== 'ref' && k !== 'loc' && k !== 'sig') walk(v);
    };
    walk(node);
  }

  run() {
    const ast = this.ast;
    // import
    for (const spec of ast.imports) {
      if (!PACKAGES[spec.path]) {
        this.report(new GoUnsupportedError(`パッケージ "${spec.path}"`, spec.loc, `package "${spec.path}"`));
        continue;
      }
      const name = spec.alias ?? pkgName(spec.path);
      if (name === '_') continue;   // import _ "strings"：名前を付けない（使わなくてもエラーにしない）
      if (this.imports.has(name)) {
        this.report(spec.alias
          ? this.error(`名前 ${name} は、ほかの import ですでに使っています（別名を変えます）`, spec, `${name} redeclared in this block`)
          : this.error(`"${spec.path}" を 2 回 import しています`, spec, `${name} redeclared in this block`));
        continue;
      }
      this.imports.set(name, { kind: 'pkg', name, path: spec.path, used: false, node: spec });
    }
    // 型の名前を先に登録する（互いに参照する型のため）
    const typeDecls = ast.body.filter(d => d.type === 'TypeDeclaration');
    for (const d of typeDecls) {
      if (d.id.name === 'init') { this.report(this.initNotFunc(d.id)); continue; }
      if (this.pkg.names.has(d.id.name)) { this.report(this.redeclared(d.id)); continue; }
      if (d.typeParams) { this.declareGenericType(d, this.pkg); continue; }
      const t = d.alias ? null : named(d.id.name);
      this.pkg.names.set(d.id.name, { kind: 'type', name: d.id.name, type: t, decl: d });
    }
    // map のキーが比べられるかは、後で宣言する型（type A struct { m map[K]int } の後の type K …）の中身が決まってから調べる（台帳 XR-071）
    this.deferMapKeys = true;
    for (const d of typeDecls) if (d.id.name !== 'init' && !d.typeParams) this.guard(() => this.resolveTypeDecl(d, this.pkg), d);
    this.deferMapKeys = false;
    this.flushMapKeys();
    // 関数の宣言（シグネチャ）とメソッド。シグネチャで止まると本体を検査しないので、本体の中の「パッケージ.名前」も
    // 使ったことにする（func f(s *textbox.Screen) の中の bufio を「使っていない」と言わない。台帳 XR-045）
    for (const d of ast.body.filter(x => x.type === 'FunctionDeclaration')) {
      this.guard(() => this.declareFunc(d), d);
    }
    // パッケージの定数・変数（書いた順）
    for (const d of ast.body) {
      if (d.type === 'ConstDeclaration') this.guard(() => this.constDecl(d, this.pkg));
      if (d.type === 'VariableDeclaration') this.guard(() => this.varDecl(d, this.pkg, true));
    }
    // 関数の本体
    for (const d of ast.body.filter(x => x.type === 'FunctionDeclaration')) {
      if (d.sig) this.guard(() => this.funcBody(d, d.sig, this.pkg));
      else if (d.tparams) this.guard(() => this.genericBody(d));
    }
    // 総称型のメソッドの写しの本体（型の実体ができたときに積んだもの。検査の途中で増える）
    while (this.pendingBodies.length) this.guard(this.pendingBodies.shift());
    // 使っていない import
    for (const imp of this.imports.values()) {
      if (imp.used) continue;
      // 別名を付けたとき（パッケージの名前と違う名前）は、本物は別名も文面に入れる
      if (imp.name !== pkgName(imp.path)) {
        this.report(this.error(`import した "${imp.path}"（別名 ${imp.name}）を使っていません（使わないパッケージは import しません）`, imp.node, `"${imp.path}" imported as ${imp.name} and not used`));
      } else {
        this.report(this.error(`import した "${imp.path}" を使っていません（使わないパッケージは import しません）`, imp.node, `"${imp.path}" imported and not used`));
      }
    }
    const main = this.pkg.names.get('main');
    if (!main || main.kind !== 'func') {
      this.report(this.error('main 関数（func main() { … }）がありません', { loc: { line: 1, column: 1 } }, 'function main is undeclared in the main package'));
    }
    if (this.errors.length) {
      this.errors.sort((a, b) => (a.loc?.line ?? 0) - (b.loc?.line ?? 0) || (a.loc?.column ?? 0) - (b.loc?.column ?? 0));
      throw this.errors[0];
    }
  }

  /** パッケージの init は関数にだけ使える名前（本物：cannot declare init - must be func） */
  initNotFunc(id) {
    return this.error('init は、main の前に自動で呼ばれる関数の名前です。変数・定数・型の名前には使えません', id, 'cannot declare init - must be func');
  }

  redeclared(id) {
    return this.error(`${id.name} は、同じ所ですでに宣言されています`, id, `${id.name} redeclared in this block`);
  }

  // ── 型 ──

  /** 型の式 → GoType */
  resolveType(te, env) {
    if (!te) return null;
    switch (te.kind) {
      case 'name': {
        const e = env.lookup(te.name);
        if (!e) throw this.error(`型 ${te.name} が見つかりません`, te, `undefined: ${te.name}`);
        if (e.kind !== 'type') throw this.error(`${te.name} は型ではありません`, te, `${te.name} is not a type`);
        if (e.unsupported) throw new GoUnsupportedError(`型 ${te.name}`, te.loc, `type ${te.name}`);
        if (e.generic) throw this.genericWithoutInst(e, te);
        if (!e.type) this.resolveTypeDecl(e.decl, env);   // 別名を先に
        if (!this.inConstraint && !e.type.typeParam && isConstraintIface(e.type)) {
          // 型の和・comparable を含むインターフェースは、型パラメータの制約にだけ書ける（ADR-007）
          throw this.error(`${te.name} は、型パラメータの制約（[T ${te.name}]）にだけ書けます（変数の型には使えません）`, te,
            `cannot use type ${te.name} outside a type constraint: ${under(e.type).terms ? 'interface contains type constraints' : 'interface is (or embeds) comparable'}`);
        }
        return e.type;
      }
      // 総称型の実体 Stack[int]・Pair[string, int]（ADR-007）
      case 'inst': {
        if (te.qualified) return this.pkgGenericType(te, env);
        const e = env.lookup(te.name);
        if (!e) throw this.error(`型 ${te.name} が見つかりません`, te, `undefined: ${te.name}`);
        if (e.kind !== 'type') throw this.error(`${te.name} は型ではありません`, te, `${te.name} is not a type`);
        if (!e.generic) throw this.error(`${te.name} は総称型ではないので、[…] で型引数を書けません`, te, `invalid operation: ${typeExprString(te).replace(/, /g, ',')} (${te.name} is not a generic type)`);
        const tps = e.decl.tparams;
        if (te.args.length !== tps.length) {
          const few = te.args.length < tps.length;
          throw this.error(`${te.name} の型引数は ${tps.length} 個です（${te.args.length} 個書いています）`, te,
            `${few ? 'not enough' : 'too many'} type arguments for type ${te.name}: have ${te.args.length}, want ${tps.length}`);
        }
        const targs = te.args.map(a => this.resolveType(a, env));
        // 型パラメータのままの型引数（総称関数の本体の Pair[K, V]）は、制約を調べない
        tps.forEach((tp, i) => { if (!hasTypeParam(targs[i])) this.satisfy(targs[i], tp, { name: te.name }, te.args[i], true); });
        return this.instantiateType(e, targs);
      }
      // 制約の型の和（int | float64・~int）：型の集まりを持つインターフェース（ADR-007）
      case 'union': {
        const t = ifaceOf([]);
        t.terms = te.terms.map(tm => ({ tilde: tm.tilde, type: this.resolveType(tm.type, env) }));
        return t;
      }
      case 'qualified': {
        // パッケージの型（strings.Builder）：import は使ったことにする（使っていない import のエラーを先に出さない）
        const [pkgName, member] = te.name.split('.');
        const imp = this.imports.get(pkgName);
        if (imp) imp.used = true;
        const m = imp && PACKAGES[imp.path][member];
        if (m?.isType && isConstraintIface(m.type) && !this.inConstraint) {
          throw this.error(`${te.name} は、型パラメータの制約（[T ${te.name}]）にだけ書けます（変数の型には使えません）`, te, `cannot use type ${te.name} outside a type constraint: interface contains type constraints`);
        }
        if (m?.isType) return m.type;   // sort.Interface
        if (m?.genericType) {
          throw this.error(`総称型 ${te.name}[${m.genericType.decl}] は、型引数を書かないと使えません（${te.name}[int] のように書きます）`, te,
            `cannot use generic type ${te.name}[${m.genericType.decl}] without instantiation`);
        }
        throw new GoUnsupportedError(`型 ${te.name}`, te.loc, `type ${te.name}`);
      }
      case 'pointer': return pointerTo(this.resolveType(te.elem, env));
      case 'slice': return sliceOf(this.resolveType(te.elem, env));
      case 'chan': return chanOf(this.resolveType(te.elem, env), te.dir);
      case 'map': {
        const k = this.resolveType(te.key, env);
        if (unresolvedType(k)) this.pendingMapKeys.push({ k, node: te.key });   // 中身がまだ決まっていない型：決まってから調べる
        else this.checkMapKey(k, te.key);
        return mapOf(k, this.resolveType(te.elem, env));
      }
      case 'array': {
        // [...] は複合リテラル（[...]int{1, 2}）の型の位置だけで書ける。そこは compositeType が先に長さを数える
        if (!te.len) throw this.error('[...] は、配列のリテラル（[...]int{1, 2, 3}）の中だけで書けます。型には長さを書きます（[3]int）', te, 'invalid use of [...] array (outside a composite literal)');
        // 本物（types2 の arrayLength）と同じ分け方：名前なら、見つからない・定数でない（名前は使ったことにしない）を先に調べる
        if (te.len.type === 'Identifier') {
          const name = te.len.name;
          const e = env.lookup(name);
          if (!e) throw this.error(`${name} が見つかりません（宣言していない名前です）`, te.len, `undefined array length ${name} or missing type constraint`);
          if (e.kind !== 'const' && e.kind !== 'iota') throw this.error(`配列の長さには、定数の整数を書きます（${name} は定数ではありません）`, te.len, `invalid array length ${name}`);
        }
        const x = this.expr(te.len, env);
        if (x.mode !== 'const') {
          throw this.error('配列の長さには、定数の整数を書きます', te.len, `array length ${exprString(te.len)} (${this.desc(x)}) must be constant`);
        }
        if (!isInteger(x.type) && !(isUntyped(x.type) && Number.isInteger(Number(x.val)))) {
          throw this.error('配列の長さには、整数を書きます', te.len, `array length ${exprString(te.len)} (${this.desc(x)}) must be integer`);
        }
        const n = Number(x.val);
        if (n < 0) throw this.error('配列の長さは 0 以上にします', te.len, `invalid array length ${exprString(te.len)}`);
        return arrayOf(this.resolveType(te.elem, env), n);
      }
      case 'struct': {
        const seen = new Set();
        const fields = te.fields.map(f => {
          if (seen.has(f.name)) throw this.error(`フィールド ${f.name} が 2 回あります`, f, `${f.name} redeclared`);
          seen.add(f.name);
          return { name: f.name, type: this.resolveType(f.typeExpr, env), embedded: !!f.embedded };
        });
        return structOf(fields);
      }
      case 'func': return this.signature(te.params, te.results, env).type;
      case 'iface': {
        const methods = te.methods.map(m => ({ name: m.name, type: this.signature(m.params, m.results, env).type }));
        if (!te.embeds?.length) return methods.length ? ifaceOf(methods) : ANY;
        // 埋め込んだインターフェースのメソッドを足す（同じ名前・同じ型なら 1 つにまとめる。本物の Go 1.14 から）
        const all = [...methods];
        let terms = null;
        let cmpable = false;
        for (const ee of te.embeds) {
          const prev = this.inConstraint;
          this.inConstraint = true;
          let et;
          try { et = this.resolveType(ee, env); } finally { this.inConstraint = prev; }
          if (et.kind === 'named' && !et.underlying) {
            // 埋め込んだ型の中身がまだ決まっていない：いま中身を決めている型なら、互いに埋め込み合っている
            if (this.resolving.has(et.name)) {
              throw this.error(`インターフェース ${et.name} が、埋め込みをたどると自分自身を含んでいます`, this.resolving.get(et.name), `invalid recursive type ${et.name}`);
            }
            this.resolveTypeDecl(env.lookup(et.name).decl, env);
          }
          // 型を 1 つだけ書いた制約（interface{ int }）は、その型だけの和
          if (!isIface(et)) { terms = [{ tilde: false, type: et }]; continue; }
          if (under(et).terms) terms = under(et).terms;
          if (under(et).comparable) cmpable = true;
          for (const m of under(et).methods) {
            const dup = all.find(x => x.name === m.name);
            if (!dup) all.push(m);
            else if (!identical(dup.type, m.type)) throw this.error(`メソッド ${m.name} が、違う型で 2 回あります`, ee, `duplicate method ${m.name}`);
          }
        }
        const t = ifaceOf(all);
        if (terms) t.terms = terms;
        if (cmpable) t.comparable = true;
        // 型の書き方（文面）は、本物と同じく書いたメソッド・埋め込んだ型の順
        t.written = [...methods.map(m => `${m.name}${typeString(m.type).slice(4)}`), ...te.embeds.map(e => (e.kind === 'union' ? e.terms.map(tm => (tm.tilde ? '~' : '') + typeExprString(tm.type)).join(' | ') : e.name))];
        return t;
      }
    }
    throw new GoUnsupportedError('この型の書き方', te.loc, 'this type syntax');
  }

  /** map のキーの型 k が == で比べられるか */
  checkMapKey(k, node) {
    // 文面の型は、本物と同じく書いた名前（別名 type C = D なら C）
    const name = node.kind === 'name' ? node.name : typeString(k);
    if (!comparable(k)) throw this.error(`map のキーには、== で比べられる型を使います（${name} は比べられません）`, node, `invalid map key type ${name}`);
  }

  /** 後回しにした map のキーの検査を行う（型の宣言の中身が決まった後） */
  flushMapKeys() {
    const list = this.pendingMapKeys;
    this.pendingMapKeys = [];
    for (const { k, node } of list) this.guard(() => { if (!unresolvedType(k)) this.checkMapKey(k, node); });
  }

  resolveTypeDecl(d, env) {
    try { this.resolveTypeDeclBody(d, env); } finally {
      if (!this.deferMapKeys && this.resolving.size === 0 && this.pendingMapKeys.length) this.flushMapKeys();
    }
  }

  resolveTypeDeclBody(d, env) {
    const entry = env.names.get(d.id.name);
    if (d.alias) {
      if (!entry.type) entry.type = this.resolveType(d.typeExpr, env);
      return;
    }
    if (entry.type.underlying) return;
    this.resolving.set(d.id.name, d.id);
    let u;
    try { u = this.resolveType(d.typeExpr, env); } finally { this.resolving.delete(d.id.name); }
    entry.type.underlying = u.kind === 'named' ? (u.underlying ?? (this.resolveTypeDecl(env.lookup(u.name).decl, env), u.underlying)) : u;
  }

  /** 引数と戻り値 → { type, params: [{ name, type }], results: [{ name, type }] } */
  signature(params, results, env) {
    const ps = params.map(p => ({ name: p.name, type: this.resolveType(p.typeExpr, env), variadic: p.variadic, node: p }));
    const variadic = ps.length > 0 && ps[ps.length - 1].variadic;
    if (ps.some((p, i) => p.variadic && i < ps.length - 1)) {
      throw this.error('... は最後の引数にだけ付けます', params[0], 'can only use ... with final parameter');
    }
    if (variadic) ps[ps.length - 1].type = sliceOf(ps[ps.length - 1].type);
    const rs = results.map(r => ({ name: r.name, type: this.resolveType(r.typeExpr, env), loc: r.loc }));
    const names = { params: params.map(p => (p.unnamed ? null : p.name)), results: results.map(r => r.name ?? null) };
    return { type: funcOf(ps.map(p => p.type), rs.map(r => r.type), variadic, names), params: ps, results: rs };
  }

  declareFunc(d) {
    if (d.typeParams) {
      // 総称関数（ADR-007）：呼び出しごとに型引数を決め、その型で本体を写して検査する（instantiate）。ここでは制約だけを読む
      if (this.pkg.names.has(d.id.name)) throw this.redeclared(d.id);
      Object.defineProperty(d, 'pristine', { value: cloneNode(d) });
      Object.defineProperty(d, 'instances', { value: [] });
      this.inConstraint = true;
      try { d.tparams = d.typeParams.map(tp => ({ name: tp.name, loc: tp.loc, constraint: asConstraint(this.resolveType(tp.constraint, this.pkg)) })); } finally { this.inConstraint = false; }
      this.pkg.names.set(d.id.name, { kind: 'func', generic: true, name: d.id.name, decl: d });
      d.qualifiedName = d.id.name;
      return;
    }
    if (d.recv) {
      const rt0 = d.recv.typeExpr.kind === 'pointer' ? d.recv.typeExpr.elem : d.recv.typeExpr;
      const g = rt0.kind === 'inst' || rt0.kind === 'name' ? this.pkg.lookup(rt0.name) : null;
      if (g?.generic) {
        if (rt0.kind === 'name') throw this.genericWithoutInst(g, rt0);
        return this.declareGenericMethod(d, g, rt0);
      }
    }
    const sig = this.signature(d.params, d.results, this.pkg);
    d.sig = sig;
    if (d.recv) {
      // メソッド：レシーバの型（T か *T。T はこのパッケージで名前を付けた型）
      let rt = d.recv.typeExpr;
      const ptrRecv = rt.kind === 'pointer';
      if (ptrRecv) rt = rt.elem;
      const e = rt.kind === 'name' ? this.pkg.lookup(rt.name) : null;
      if (!e || e.kind !== 'type' || e.type?.kind !== 'named' || e.type.predeclared) {
        throw this.error(`メソッドのレシーバには、このプログラムで type で名前を付けた型を書きます`, d.recv, `cannot define new methods on non-local type ${typeExprString(rt)}`);
      }
      const T0 = e.type;
      if (isPointer(T0) || isIface(T0)) throw this.error('ポインタ・インターフェースの型にはメソッドを定義できません', d.recv, `invalid receiver type ${typeString(T0)}`);
      if (T0.methods.has(d.id.name)) throw this.error(`メソッド ${typeString(T0)}.${d.id.name} はすでに定義されています`, d.id, `method ${typeString(T0)}.${d.id.name} already declared`);
      if (isStruct(T0) && under(T0).fields.some(f => f.name === d.id.name)) {
        throw this.error(`${typeString(T0)} には同じ名前のフィールド ${d.id.name} があります`, d.id, `field and method with the same name ${d.id.name}`);
      }
      d.recvType = ptrRecv ? pointerTo(T0) : T0;
      d.ptrRecv = ptrRecv;
      T0.methods.set(d.id.name, { name: d.id.name, type: sig.type, ptrRecv, decl: d });
      d.qualifiedName = `${T0.name}.${d.id.name}`;
      return;
    }
    if (d.id.name === 'init') {
      // init は何個でも書ける。名前は登録しない（呼ぶ・値として使うと undefined: init）
      d.qualifiedName = 'init';
      if (d.params.length || d.results.length) {
        throw this.error('init 関数には、引数も戻り値も書きません', d.id, 'func init must have no arguments and no return values');
      }
      return;
    }
    if (this.pkg.names.has(d.id.name)) throw this.redeclared(d.id);
    this.pkg.names.set(d.id.name, { kind: 'func', name: d.id.name, type: sig.type, decl: d });
    d.qualifiedName = d.id.name;
    if (d.id.name === 'main' && (d.params.length || d.results.length)) {
      throw this.error('main 関数には、引数も戻り値も書きません', d.id, 'func main must have no arguments and no return values');
    }
  }

  // ── 宣言 ──

  /** 変数を登録する */
  declareVar(env, id, type, global = false) {
    id.gtype = type;
    if (id.name === '_') return null;
    if (global && id.name === 'init') throw this.initNotFunc(id);
    if (env.names.has(id.name) && env.kind !== 'universe') throw this.redeclared(id);
    const v = { kind: 'var', name: id.name, type, decl: id, used: false, global, fnNode: global ? null : this.fnNode };
    env.names.set(id.name, v);
    id.ref = v;
    if (!global) this.currentFnVars?.push(v);
    return v;
  }

  varDecl(d, env, global = false) {
    if (d.kind === ':=') return this.shortVarDecl(d, env);
    try {
      this.varDecl0(d, env, global);
    } catch (e) {
      // 本物（types2）は、誤りのある宣言の変数も「型の分からない変数」として登録し、あとの文も調べる。
      // 後の文で使えば「使っていない」とも「undefined」とも言わない（phase1-report.md 3 節）
      for (const { id } of d.declarations) {
        if (id.name !== '_' && !env.names.has(id.name)) this.declareVar(env, id, T.invalid, global);
      }
      throw e;
    }
  }

  varDecl0(d, env, global) {
    const ids = d.declarations.map(x => x.id);
    const declType = d.typeExpr ? this.resolveType(d.typeExpr, env) : null;
    const values = d.values;
    let types;
    if (values.length === 0) {
      types = ids.map(() => declType);
    } else if (d.tupleInit) {
      const x = this.expr(d.tupleInit, env);
      const tt = this.tupleTypes(x, d.tupleInit, ids.length, 'variable');
      types = tt.map(t => declType ?? t);
      if (declType) tt.forEach((t, i) => this.assignTypes(t, declType, d.tupleInit, 'variable declaration'));
    } else {
      if (values.length !== ids.length) throw this.countMismatch(ids.length, values.length, values[0] ?? d, 'variable');
      types = values.map((v, i) => {
        const x = this.expr(v, env);
        if (x.type?.kind === 'tuple') this.tupleTypes(x, v, ids.length, 'variable');
        this.single(x, v);
        if (declType) { this.assign(x, declType, 'variable declaration'); return declType; }
        if (x.mode === 'nil') throw this.error('型を書かずに nil を入れることはできません（var x *T = nil のように型を書きます）', v, 'use of untyped nil in variable declaration');
        this.convertUntyped(x, defaultType(x.type), 'variable declaration');
        return x.type;
      });
    }
    ids.forEach((id, i) => this.declareVar(env, id, types[i], global));
  }

  shortVarDecl(d, env) {
    const ids = d.declarations.map(x => x.id);
    let types;
    if (d.tupleInit) {
      const x = this.expr(d.tupleInit, env);
      types = this.tupleTypes(x, d.tupleInit, ids.length, 'variable');
    } else {
      if (d.values.length !== ids.length) {
        ids.forEach(id => { if (!env.names.has(id.name) && id.name !== '_') this.declareVar(env, id, T.invalid); });
        throw this.countMismatch(ids.length, d.values.length, d.values[0] ?? d, 'variable');
      }
      types = d.values.map(v => {
        const x = this.expr(v, env);
        if (x.type?.kind === 'tuple') this.tupleTypes(x, v, ids.length, 'variable');
        this.single(x, v);
        if (x.mode === 'nil') throw this.error('型を書かずに nil を入れることはできません（var x *T = nil のように型を書きます）', v, 'use of untyped nil in assignment');
        return x;
      });
    }
    // 新しい変数が 1 つもなければエラー（すでにある変数には代入する）
    const fresh = ids.filter(id => id.name !== '_' && !env.names.has(id.name));
    if (fresh.length === 0) {
      throw this.error(':= の左には、新しい変数を少なくとも 1 つ書きます（すでにある変数に入れるなら = を使います）', { loc: d.opLoc ?? ids[ids.length - 1].loc }, 'no new variables on left side of :=');
    }
    d.redeclared = [];
    ids.forEach((id, i) => {
      const t = types[i];
      if (id.name !== '_' && env.names.has(id.name)) {
        // すでにある変数：代入
        const v = env.names.get(id.name);
        id.ref = v;
        id.gtype = v.type;
        d.redeclared.push(id.name);
        if (t instanceof GoType) this.assignTypes(t, v.type, d.tupleInit, 'assignment');
        else this.assign(t, v.type, 'assignment');
        return;
      }
      let type;
      if (t instanceof GoType) type = t;
      else { this.convertUntyped(t, defaultType(t.type), 'assignment'); type = t.type; }
      this.declareVar(env, id, type);
    });
  }

  /** 複数の値を返す呼び出しの型の列（数が合わなければエラー） */
  tupleTypes(x, node, n, what) {
    const call = node.type === 'CallExpression' ? exprString(node.callee) : null;
    if (x.mode === 'novalue') throw this.error(`${exprString(node)} は値を返しません`, node, `${exprString(node)} (no value) used as value`);
    const types = x.type?.kind === 'tuple' ? x.type.types : [x.type];
    if (node.type === 'MemberExpression' && node.computed && isMap(node.object.gtype) && n === 2) {
      // v, ok := m[k]
      node.commaOk = true;
      return [x.type, T.bool];
    }
    if (node.type === 'TypeAssertion' && n === 2) { node.commaOk = true; return [x.type, T.bool]; }
    // v, ok := <-ch
    if (node.type === 'UnaryExpression' && node.operator === '<-' && n === 2) { node.commaOk = true; return [x.type, T.bool]; }
    if (types.length !== n) {
      throw this.error(`左の${what === 'variable' ? '変数' : '式'}は ${n} 個ですが、${call ?? exprString(node)} が返す値は ${types.length} 個です`, node,
        `assignment mismatch: ${n} ${what}${n > 1 ? 's' : ''} but ${call ? `${call} returns` : `${exprString(node)} has`} ${types.length} value${types.length > 1 ? 's' : ''}`);
    }
    return types;
  }

  countMismatch(nl, nr, node, what) {
    return this.error(`左の${what === 'variable' ? '変数' : '式'}は ${nl} 個ですが、右の値は ${nr} 個です（数をそろえます）`, node,
      `assignment mismatch: ${nl} ${what}${nl > 1 ? 's' : ''} but ${nr} value${nr > 1 ? 's' : ''}`);
  }

  constDecl(d, env) {
    for (const spec of d.specs) {
      const declType = spec.typeExpr ? this.resolveType(spec.typeExpr, env) : null;
      if (spec.values.length !== spec.names.length) {
        const fewer = spec.values.length < spec.names.length;
        throw this.error(fewer ? '定数の値が足りません' : '定数の値が多すぎます', spec.names[0],
          fewer ? `missing init expr for ${spec.names[spec.values.length].name}` : 'extra init expr');
      }
      spec.names.forEach((id, i) => {
        const v = spec.values[i];
        this.iota = BigInt(spec.iota);
        const x = this.expr(v, env);
        this.iota = undefined;
        if (x.mode !== 'const') throw this.error(`${exprString(v)} は定数ではありません（const には、コンパイルのときに決まる値を書きます）`, v, `${exprString(v)} (${this.desc(x)}) is not constant`);
        if (declType) this.assign(x, declType, 'constant declaration');
        id.gtype = x.type;
        if (id.name === '_') return;
        if (env === this.pkg && id.name === 'init') throw this.initNotFunc(id);
        if (env.names.has(id.name)) throw this.redeclared(id);
        env.names.set(id.name, { kind: 'const', name: id.name, type: x.type, val: x.val, decl: id });
      });
    }
  }

  // ── 関数 ──

  funcBody(d, sig, outer) {
    const prevFn = this.fnNode;
    d.outerFn = prevFn ?? null;
    Object.defineProperty(d, 'outerFn', { enumerable: false });
    this.fnNode = d;
    try { this.funcBody0(d, sig, outer); } finally { this.fnNode = prevFn; }
  }

  funcBody0(d, sig, outer) {
    const env = new Env(outer, 'function');
    env.fn = { sig, node: d, hasNamedResults: sig.results.some(r => r.name) };
    const vars = [];
    env.fnVars = vars;
    const prevVars = this.currentFnVars;
    this.currentFnVars = vars;
    if (d.recv) {
      d.recv.gtype = d.recvType;
      if (d.recv.name !== '_' && !d.recv.unnamed) this.declareVar(env, d.recv, d.recvType).used = true;
    }
    sig.params.forEach((p, i) => {
      const id = d.params[i];
      if (id.name !== '_' && !id.unnamed) this.declareVar(env, id, p.type).used = true;
      else id.gtype = p.type;
    });
    d.resultVars = sig.results.map((r, i) => {
      const id = d.results[i];
      if (!r.name) return null;
      const node = { type: 'Identifier', name: r.name, loc: r.loc, end: null };
      if (r.name !== '_') this.declareVar(env, node, r.type).used = true;
      return { name: r.name, type: r.type };
    });
    // 本体のブロックは引数と同じスコープ
    const body = d.body;
    this.stmts(body.body, env);
    if (sig.results.length && !this.terminates(body)) {
      this.report(this.error(`関数 ${d.id?.name ?? ''} の最後に return がありません（値を返す関数は、どの道を通っても return で終わります）`.replace('関数  ', '関数 '), { loc: d.bodyEnd }, 'missing return'));
    }
    this.currentFnVars = prevVars;
    for (const v of vars) {
      if (!v.used && v.type !== T.invalid) {
        this.report(this.error(`変数 ${v.name} を宣言しましたが、使っていません（Go では、使わない変数はエラーです）`, v.decl, `declared and not used: ${v.name}`));
      }
    }
  }

  /** 文が終わりの文か（return・panic・無限の for など。Go の仕様の Terminating statements） */
  terminates(s) {
    if (!s) return false;
    switch (s.type) {
      case 'ReturnStatement': return true;
      case 'ExpressionStatement':
        return s.expression.type === 'CallExpression' && s.expression.callee.type === 'Identifier' && s.expression.callee.ref?.kind === 'builtin' && s.expression.callee.name === 'panic'
          || (s.expression.type === 'CallExpression' && s.expression.callKind === 'pkg' && s.expression.pkgFunc === 'os.Exit' && false);
      case 'BlockStatement': return s.body.length > 0 && this.terminates(s.body[s.body.length - 1]);
      case 'IfStatement': return !!s.alternate && this.terminates(s.consequent) && this.terminates(s.alternate);
      case 'ForStatement': return !s.test && !s.hasBreak;
      case 'SwitchStatement':
        return !s.hasBreak && s.cases.some(c => c.default)
          && s.cases.every(c => (c.consequent.length && (this.terminates(c.consequent[c.consequent.length - 1]) || c.consequent[c.consequent.length - 1].type === 'FallthroughStatement')));
      case 'SelectStatement':
        return !s.hasBreak && s.cases.every(c => c.consequent.length && this.terminates(c.consequent[c.consequent.length - 1]));
      case 'LabeledStatement': return this.terminates(s.body);
    }
    return false;
  }

  // ── 文 ──

  stmts(list, env) {
    for (const s of list) this.guard(() => this.stmt(s, env), s, env);
  }

  stmt(s, env) {
    switch (s.type) {
      case 'VariableDeclaration': return this.varDecl(s, env);
      case 'ConstDeclaration': return this.constDecl(s, env);
      case 'TypeDeclaration': {
        if (env.names.has(s.id.name)) throw this.redeclared(s.id);
        if (s.typeParams) { this.declareGenericType(s, env); return; }
        env.names.set(s.id.name, { kind: 'type', name: s.id.name, type: s.alias ? null : named(s.id.name), decl: s });
        this.resolveTypeDecl(s, env);
        return;
      }
      case 'ExpressionStatement': return this.exprStmt(s, env);
      case 'BlockStatement': {
        const b = new Env(env);
        this.stmts(s.body, b);
        return;
      }
      case 'IfStatement': {
        const e = new Env(env);
        if (s.init) this.guard(() => this.stmt(s.init, e), s.init, e);
        this.guard(() => this.condition(s.test, e, 'if statement'), s.test, e);
        this.guard(() => this.stmt(s.consequent, e));
        if (s.alternate) this.guard(() => this.stmt(s.alternate, e));
        return;
      }
      case 'ForStatement': {
        const e = new Env(env);
        if (s.init) this.guard(() => this.stmt(s.init, e), s.init, e);
        if (s.test) this.guard(() => this.condition(s.test, e, 'for statement'), s.test, e);
        if (s.update) {
          if (s.update.type === 'VariableDeclaration') throw this.error('for の 3 つ目には := を書けません', s.update, 'cannot declare in post statement of for loop');
          this.stmt(s.update, e);
        }
        this.loop(s, () => this.stmt(s.body, e), env);
        return;
      }
      case 'ForOfStatement': return this.rangeStmt(s, env);
      case 'SwitchStatement': return this.switchStmt(s, env);
      case 'SelectStatement': return this.selectStmt(s, env);
      case 'ReturnStatement': return this.returnStmt(s, env);
      case 'BreakStatement': case 'ContinueStatement': {
        const brk = s.type === 'BreakStatement';
        const targets = this.breakables ?? [];
        const target = s.label ? targets.find(t => t.label === s.label) : [...targets].reverse().find(t => brk || t.loop);
        if (s.label && !target) {
          throw this.error(`ラベル ${s.label} の付いた${brk ? '' : 'ループの'}文の中ではありません`, s, `invalid ${brk ? 'break' : 'continue'} label ${s.label}`);
        }
        if (!target) {
          throw this.error(brk ? 'break は for・switch の中でだけ使えます' : 'continue は for の中でだけ使えます', s,
            brk ? 'break is not in a loop, switch, or select' : 'continue is not in a loop');
        }
        if (s.label) target.used = true;
        if (!brk && !target.loop) throw this.error(`ラベル ${s.label} はループに付いていません`, s, `invalid continue label ${s.label}`);
        if (brk) target.node.hasBreak = true;
        if (s.label) target.used = true;
        return;
      }
      case 'LabeledStatement': {
        const entry = { label: s.label, node: s.body, loop: ['ForStatement', 'ForOfStatement'].includes(s.body?.type), used: false, labeled: true };
        this.pendingLabel = entry;
        this.stmt(s.body, env);
        if (!entry.used) throw this.error(`ラベル ${s.label} を使っていません`, s, `label ${s.label} defined and not used`);
        return;
      }
      case 'DeferStatement': {
        const call = s.call;
        const x = this.expr(call, env, { stmt: true });
        if (call.callKind === 'conversion') throw this.error('defer の後には関数の呼び出しを書きます（型の変換は書けません）', call, `defer requires function call, not conversion`);
        if (call.callKind === 'builtin' && !['panic', 'print', 'println', 'delete', 'copy', 'clear', 'recover', 'close'].includes(call.callee.name)) {
          throw this.error(`defer の後に ${call.callee.name} は書けません`, call, `defer discards result of ${exprString(call)}`);
        }
        return x;
      }
      case 'GoStatement': {
        const call = s.call;
        if (call.type !== 'CallExpression') throw this.error('go の後には関数の呼び出しを書きます', call, 'expression in go must be function call');
        const x = this.expr(call, env, { stmt: true });
        if (call.callKind === 'conversion') throw this.error('go の後には関数の呼び出しを書きます（型の変換は書けません）', call, `go requires function call, not conversion`);
        if (call.callKind === 'builtin' && !['panic', 'print', 'println', 'delete', 'copy', 'clear', 'recover', 'close'].includes(call.callee.name)) {
          throw this.error(`go の後に ${call.callee.name} は書けません`, call, `go discards result of ${exprString(call)}`);
        }
        return x;
      }
      case 'SendStatement': {
        // 送信 ch <- v：向きと型を調べる
        const c = this.expr(s.channel, env);
        this.single(c, s.channel);
        const v = this.expr(s.value, env);
        this.single(v, s.value);
        const u = under(c.type);
        if (u?.kind !== 'chan') throw this.error(`${exprString(s.channel)} はチャネルではないので、<- で送れません`, s, `invalid operation: cannot send to non-channel ${typeString(u)} ${exprString(s.channel)} (${this.desc(c)})`);
        if (u.dir === 'recv') throw this.error(`${exprString(s.channel)} は受け取るだけのチャネル（${typeString(c.type)}）なので、送れません`, s, `invalid operation: cannot send to receive-only channel ${typeString(u)} ${exprString(s.channel)} (${this.desc(c)})`);
        this.assign(v, u.elem, 'send');
        s.elemType = u.elem;
        return;
      }
      case 'FallthroughStatement': {
        if (!this.fallthroughOk?.has(s)) throw this.error('fallthrough は switch の case の最後の文にだけ書けます', s, 'fallthrough statement out of place');
        return;
      }
      case 'EmptyStatement': return;
    }
    throw new GoUnsupportedError(`文（${s.type}）`, s.loc, `statement (${s.type})`);
  }

  /** for・switch の中（break・continue の行き先） */
  loop(node, fn, env, isLoop = true) {
    const entry = this.pendingLabel?.node === node ? this.pendingLabel : { label: null, node, loop: isLoop };
    this.pendingLabel = null;
    entry.loop = isLoop;
    entry.node = node;
    this.breakables = [...(this.breakables ?? []), entry];
    try { fn(); } finally { this.breakables = this.breakables.slice(0, -1); }
  }

  condition(test, env, where) {
    const x = this.expr(test, env);
    this.single(x, test);
    if (!isBoolean(x.type)) throw this.error(`${where.split(' ')[0]} の条件には、真か偽になる式（bool）を書きます`, test, `non-boolean condition in ${where}`);
    this.convertUntyped(x, T.bool, where);
  }

  exprStmt(s, env) {
    const e = s.expression;
    if (e.type === 'AssignmentExpression') return this.assignStmt(e, env);
    if (e.type === 'UpdateExpression') {
      // x++ は x を使ったことになる（本物と同じ。x = 2 だけは使ったことにならない）
      const x = this.expr(e.argument, env);
      if (!isNumeric(x.type)) throw this.error(`${e.operator} は数の変数にだけ使えます`, e, `invalid operation: ${exprString(e.argument)}${e.operator} (non-numeric type ${typeString(x.type)})`);
      this.assignable(x, e.argument);
      e.gtype = x.type;
      return;
    }
    const x = this.expr(e, env, { stmt: true });
    if (e.type === 'UnaryExpression' && e.operator === '<-') return;   // 受け取った値を捨てる <-ch
    if (e.type === 'CallExpression' && e.callKind !== 'conversion' && !(e.callKind === 'builtin' && !['panic', 'print', 'println', 'delete', 'copy', 'clear', 'recover', 'close'].includes(e.callee.name))) return;
    throw this.error(`${exprString(e)} の値を使っていません（式だけの文は書けません）`, e, `${exprString(e)} (${this.desc(x)}) is not used`);
  }

  /** 代入の左に書けるか（変数・ポインタの先・配列の要素・フィールド・map の要素） */
  assignable(x, node) {
    if (x.mode === 'var' || x.mode === 'mapindex' || x.mode === 'blank') return;
    if (node.type === 'MemberExpression' && !node.computed && node.object.type === 'MemberExpression' && node.object.computed && isMap(node.object.object.gtype)) {
      throw this.error(`map の要素の構造体のフィールドには、直接は代入できません（いったん変数に取り出してから入れ直します）`, node, `cannot assign to struct field ${exprString(node)} in map`);
    }
    throw this.error(`${exprString(node)} には代入できません`, node, `cannot assign to ${exprString(node)} (neither addressable nor a map index expression)`);
  }

  assignStmt(e, env) {
    const ops = e.operator;
    if (e.targets) {
      // a, b = b, a ／ a, b = f()
      if (ops !== '=') throw this.error(`${ops} の左には 1 つだけ書きます`, e, `assignment operation ${ops} requires single-valued expressions`);
      const lhs = e.targets.map(t => this.lhs(t, env));
      if (e.values.length === 1 && e.targets.length > 1) {
        const x = this.expr(e.values[0], env);
        const types = this.tupleTypes(x, e.values[0], lhs.length, 'variable');
        e.tuple = true;
        lhs.forEach((l, i) => { if (l.mode !== 'blank') this.assignTypes(types[i], l.type, e.values[0], 'multiple assignment', i); });
        return;
      }
      if (e.values.length !== lhs.length) throw this.countMismatch(lhs.length, e.values.length, e.values[0], 'variable');
      e.values.forEach((v, i) => {
        const x = this.expr(v, env);
        this.single(x, v);
        if (lhs[i].mode === 'blank') this.convertUntyped(x, defaultType(x.type), 'assignment');
        else this.assign(x, lhs[i].type, 'assignment');
      });
      return;
    }
    const l = this.lhs(e.left, env, ops !== '=');
    const x = this.expr(e.right, env);
    if (x.type?.kind === 'tuple' && ops === '=') this.tupleTypes(x, e.right, 1, 'variable');
    this.single(x, e.right);
    if (ops === '=') {
      if (l.mode === 'blank') {
        if (x.mode === 'nil') throw this.error('_ に nil は入れられません', e.right, 'use of untyped nil in assignment');
        this.convertUntyped(x, defaultType(x.type), 'assignment');
      } else this.assign(x, l.type, 'assignment');
      e.gtype = l.type;
      return;
    }
    // x += y
    const op = ops.slice(0, -1);
    const r = this.binaryTypes(op, { ...l, mode: 'value' }, x, e, e.left, e.right);
    e.opType = r.type;
    e.gtype = l.type;
  }

  /** 代入の左の式 */
  lhs(node, env, compound = false) {
    if (node.type === 'Identifier' && node.name === '_') {
      if (compound) throw this.error('_ は値として使えません', node, 'cannot use _ as value');
      node.gtype = null;
      return { mode: 'blank', type: null };
    }
    const x = this.expr(node, env, { lhs: !compound });
    this.assignable(x, node);
    return x;
  }

  rangeStmt(s, env) {
    const e = new Env(env);
    try {
      this.rangeHead(s, env, e);
    } catch (err) {
      // 本物は、range の誤りのあとも本体を検査する（本体で使う import を「使っていない」と言わない）
      this.report(err);
      for (const v of [s.key, s.value]) if (v?.type === 'Identifier' && s.define && v.name !== '_' && !e.names.has(v.name)) this.declareVar(e, v, T.invalid);
    }
    this.loop(s, () => this.stmt(s.body, e), env);
  }

  rangeHead(s, env, e) {
    const x = this.expr(s.right, env);
    this.single(x, s.right);
    let t = x.type;
    let keyT, valT;
    const u = under(t);
    if (isPointer(t) && isArray(u.elem)) { keyT = T.int; valT = under(u.elem).elem; s.rangeKind = 'array'; }
    else if (isInteger(t)) {
      const what = `${exprString(s.right)} (${this.desc(x)})`;
      if (s.value) throw this.error('整数の range では、変数は 1 つだけ書けます', s.value, `range over ${what} permits only one iteration variable`);
      if (isUntyped(t)) { this.convertUntyped(x, T.int, 'range'); t = T.int; }
      if (!isInteger(t)) throw this.error(`${exprString(s.right)} は range で回せません`, s.right, `cannot range over ${exprString(s.right)} (${this.desc(x)})`);
      keyT = x.type; valT = null; s.rangeKind = 'int';
    } else if (isString(t)) {
      keyT = T.int; valT = T.rune; s.rangeKind = 'string';
    } else {
      switch (u?.kind) {
        case 'array': keyT = T.int; valT = u.elem; s.rangeKind = 'array'; break;
        case 'slice': keyT = T.int; valT = u.elem; s.rangeKind = 'slice'; break;
        case 'map': keyT = u.key; valT = u.elem; s.rangeKind = 'map'; break;
        case 'chan': {
          const what = `${exprString(s.right)} (${this.desc(x)})`;
          if (u.dir === 'send') throw this.error(`${exprString(s.right)} は送るだけのチャネル（${typeString(t)}）なので、range で受け取れません`, s.right, `cannot range over ${what}: receive from send-only channel ${typeString(u)}`);
          if (s.value) throw this.error('チャネルの range では、変数は 1 つだけ書けます', s.value, `range over ${what} permits only one iteration variable`);
          keyT = u.elem; valT = null; s.rangeKind = 'chan';
          break;
        }
        case 'func':
          [keyT = null, valT = null] = this.rangeFuncYield(s, x, u);
          s.rangeKind = 'func';
          break;
        case 'basic':
          if (u.cls === 'string') { keyT = T.int; valT = T.rune; s.rangeKind = 'string'; break; }
        // fallthrough
        default:
          throw this.error(`${exprString(s.right)} は range で回せません`, s.right, `cannot range over ${exprString(s.right)} (${this.desc(x)})`);
      }
    }
    if (x.mode === 'const' && isString(x.type)) this.convertUntyped(x, T.string, 'range');
    if (s.rangeKind === 'func') {
      // 変数の数は yield の引数の数まで（本物は、多すぎる最初の変数の所で言う）
      const what = `${exprString(s.right)} (${this.desc(x)})`;
      if (s.key && !keyT) throw this.error(`${exprString(s.right)} の yield は引数をとらないので、range の変数は書けません`, s.key, `range over ${what} permits no iteration variables`);
      if (s.value && !valT) throw this.error(`${exprString(s.right)} の yield は引数が 1 つなので、range の変数は 1 つだけ書けます`, s.value, `range over ${what} permits only one iteration variable`);
    }
    const vars = [s.key, s.value];
    const types = [keyT, valT];
    if (s.define) {
      vars.forEach((v, i) => { if (v) { if (v.type !== 'Identifier') throw this.error(':= の左には変数の名前を書きます', v, `non-name ${exprString(v)} on left side of :=`); this.declareVar(e, v, types[i]); } });
    } else {
      vars.forEach((v, i) => {
        if (!v) return;
        const l = this.lhs(v, env);
        if (l.mode !== 'blank') this.assignTypes(types[i], l.type, v, 'range');
      });
    }
  }

  /**
   * range で回す関数（ADR-010 の 1）：func(yield func() bool)・func(yield func(K) bool)・func(yield func(K, V) bool) か調べ、
   * yield の引数の型（ループの変数の型）を返す。誤りは本物の types2 と同じ順・文面
   */
  rangeFuncYield(s, x, u) {
    const name = exprString(s.right);
    const bad = (ja, en) => this.error(`${name} は range で回せません。range で回す関数は func(yield func(...) bool) の形にします（${ja}）`, s.right,
      `cannot range over ${name} (${this.desc(x)}): func must be func(yield func(...) bool): ${en}`);
    if (u.params.length !== 1) throw bad('引数を yield の 1 つだけにします', 'wrong argument count');
    if (u.results.length !== 0) throw bad('結果を返さない関数にします', 'unexpected results');
    const y = under(u.params[0]);
    if (y?.kind !== 'func') throw bad('引数を関数にします', 'argument is not func');
    if (y.params.length > 2) throw bad('yield の引数は 2 つまでにします', 'yield func has too many parameters');
    if (y.results.length !== 1 || !identical(y.results[0], T.bool)) {
      if (y.results.length === 1 && isBoolean(y.results[0])) throw bad(`yield の結果は自分で定義した ${typeString(y.results[0])} でなく bool にします`, 'yield func returns user-defined boolean, not bool');
      throw bad('yield は bool を返す関数にします', 'yield func does not return bool');
    }
    return y.params;
  }

  /** select 文：case ごとに送信・受信（v := <-ch・v, ok = <-ch）を調べ、中の文を調べる。break は select を抜ける */
  selectStmt(s, env) {
    if (s.cases.filter(c => c.default).length > 1) {
      const [d1, d2] = s.cases.filter(c => c.default);
      this.report(this.error('default が 2 つあります', d2, `multiple defaults (first at ./main.go:${d1.loc.line}:${d1.loc.column})`));
    }
    this.loop(s, () => {
      for (const c of s.cases) {
        const e = new Env(env);
        this.guard(() => {
          if (c.send) return this.stmt(c.send, e);
          if (c.default) return undefined;
          const r = c.recvExpr;
          if (r?.type !== 'UnaryExpression' || r.operator !== '<-') {
            throw this.error('select の case には、送信（ch <- v）か受信（<-ch・v := <-ch）を書きます', c.comm ?? r ?? c, 'select case must be send or receive (possibly with assignment)');
          }
          if (c.comm) return this.stmt(c.comm, e);
          this.single(this.expr(r, e), r);
          return undefined;
        }, c, e);
        this.stmts(c.consequent, e);
      }
    }, env, false);
  }

  switchStmt(s, env) {
    if (s.typeSwitch) return this.typeSwitchStmt(s, env);
    const e = new Env(env);
    if (s.init) this.stmt(s.init, e);
    // 条件・default の誤りは記録して、後の case も調べる（中で使った変数・import を「使っていない」と先に言わない。本物の types2 と同じ。P2-017）
    let tagT = T.bool;
    let tagBad = false;   // 条件が誤り（nil など）。case の値は調べるが、条件の型とは合わせない
    if (s.discriminant) {
      this.guard(() => {
        tagBad = true;
        const tag = this.expr(s.discriminant, e);
        this.single(tag, s.discriminant);
        if (tag.mode === 'nil') throw this.error('switch に nil は書けません', s.discriminant, 'use of untyped nil in switch expression');
        this.convertUntyped(tag, defaultType(tag.type), 'switch');
        tagT = tag.type;
        tagBad = false;
      }, s.discriminant, e);
    }
    if (s.cases.filter(c => c.default).length > 1) {
      const [d1, d2] = s.cases.filter(c => c.default);
      this.report(this.error('default が 2 つあります', d2, `multiple defaults (first at ./main.go:${d1.loc.line}:${d1.loc.column})`));
    }
    this.loop(s, () => {
      s.cases.forEach((c, ci) => {
        for (const t of c.tests) {
          this.guard(() => {
            const x = this.expr(t, e);
            this.single(x, t);
            if (tagBad) return;
            if (!s.discriminant) {
              if (!isBoolean(x.type)) throw this.error('条件を書かない switch の case には、真か偽になる式を書きます', t, `invalid case ${exprString(t)} in switch (mismatched types ${typeString(x.type)} and bool)`);
              this.convertUntyped(x, T.bool, 'switch');
              return;
            }
            // case の値と switch の値の型を合わせる
            if (isUntyped(x.type)) {
              this.convertUntypedOr(x, tagT, () => this.error(`case の値 ${exprString(t)} の型が、switch の値の型 ${typeString(tagT)} と合いません`, t,
                x.mode === 'nil' ? `cannot convert nil to type ${typeString(tagT)}` : `cannot convert ${exprString(t)} (${this.desc(x)}) to type ${typeString(tagT)}`));
            } else if (!identical(x.type, tagT) && !(isIface(tagT) || isIface(x.type))) {
              throw this.error(`case の値 ${exprString(t)} の型が、switch の値の型 ${typeString(tagT)} と合いません`, t,
                `invalid case ${exprString(t)} in switch on ${exprString(s.discriminant)} (mismatched types ${typeString(x.type)} and ${typeString(tagT)})`);
            }
          });
        }
        const ce = new Env(e);
        const last = c.consequent[c.consequent.length - 1];
        this.fallthroughOk = new Set(this.fallthroughOk ?? []);
        if (last?.type === 'FallthroughStatement') {
          if (ci === s.cases.length - 1) throw this.error('最後の case では fallthrough できません', last, 'cannot fallthrough final case in switch');
          this.fallthroughOk.add(last);
        }
        this.stmts(c.consequent, ce);
      });
    }, env, false);
  }

  /** 型 switch（switch v := x.(type)）。v は case ごとの変数で、どの case でも使わなければエラー（本物と同じ） */
  typeSwitchStmt(s, env) {
    const e = new Env(env);
    if (s.init) this.stmt(s.init, e);
    const { binding, expression } = s.typeSwitch;
    if (binding?.name === '_') throw this.error(':= の左に _ だけを書くことはできません（新しい変数がありません）', binding, 'no new variable on left side of :=');
    const x = this.expr(expression, e);
    this.single(x, expression);
    // インターフェースでなくても、case の中は続けて調べる（中で使った名前を「使っていない」と数えない。本物と同じ）
    const notIface = !isIface(x.type);
    if (notIface) {
      this.report(this.error(`${exprString(expression)} はインターフェースではありません（型 switch はインターフェースの値にだけ使えます）`, expression,
        `${exprString(expression)} (${this.desc(x)}) is not an interface`));
    }
    if (s.cases.filter(c => c.default).length > 1) {
      const [d1, d2] = s.cases.filter(c => c.default);
      this.report(this.error('default が 2 つあります', d2, `multiple defaults (first at ./main.go:${d1.loc.line}:${d1.loc.column})`));
    }
    const seen = [];   // { type（nil は null）, loc }
    const vars = [];
    this.loop(s, () => {
      for (const c of s.cases) {
        c.typeList = [];
        c.types.forEach((te, i) => this.guard(() => {
          const at = c.typeNodes[i];
          const t = te ? this.resolveType(te, e) : null;
          const prev = seen.find(p => (p.type === null ? t === null : t !== null && identical(p.type, t)));
          if (prev) {
            throw this.error(`case ${at.text} が 2 回あります（同じ型の case は 1 つだけ書けます）`, { loc: at.loc },
              `duplicate case ${at.text} in type switch\n\t./main.go:${prev.loc.line}:${prev.loc.column}: previous case`);
          }
          seen.push({ type: t, loc: at.loc });
          if (t && !isIface(t) && !notIface) {
            const miss = missingMethod(t, x.type);
            if (miss) {
              throw this.error(`${exprString(expression)} の型 ${typeString(x.type)} は、${at.text} の値を持てません（${at.text} ${missJa(miss)}）`, { loc: at.loc },
                `impossible type switch case: ${at.text}\n\t${exprString(expression)} (${this.desc(x)}) cannot have dynamic type ${at.text} (${missDetail(miss)}`);
            }
          }
          c.typeList.push(t);
        }));
        const ce = new Env(e);
        if (binding) {
          // case の型が 1 つなら v はその型。nil・複数の型・default では x と同じ型
          const t = c.typeList.length === 1 && c.typeList[0] !== null && c.types.length === 1 ? c.typeList[0] : x.type;
          const v = { kind: 'var', name: binding.name, type: t, decl: binding, used: false, global: false, fnNode: this.fnNode };
          ce.names.set(binding.name, v);
          c.bindType = t;
          vars.push(v);
        }
        const last = c.consequent[c.consequent.length - 1];
        if (last?.type === 'FallthroughStatement') this.report(this.error('型 switch では fallthrough を使えません', last, 'cannot fallthrough in type switch'));
        this.stmts(c.consequent.filter(st => st !== last || last.type !== 'FallthroughStatement'), ce);
      }
    }, env, false);
    s.typeSwitch.staticType = x.type;
    if (binding && !vars.some(v => v.used)) {
      this.report(this.error(`変数 ${binding.name} を宣言しましたが、どの case でも使っていません（使わないなら switch ${exprString(expression)}.(type) と書きます）`, binding,
        `${binding.name} declared and not used`));
    }
  }

  returnStmt(s, env) {
    const fn = env.fn;
    const want = fn.sig.results.map(r => r.type);
    const args = s.arguments;
    if (args.length === 0) {
      if (want.length && !fn.hasNamedResults) {
        throw this.error(`return の後に、返す値を ${want.length} 個書きます`, s, `not enough return values\n\thave ()\n\twant (${want.map(t => typeString(t)).join(', ')})`);
      }
      s.namedReturn = want.length > 0;
      return;
    }
    if (args.length === 1 && want.length > 1) {
      const x = this.expr(args[0], env);
      if (x.type?.kind === 'tuple') {
        if (x.type.types.length !== want.length) throw this.error('返す値の数が合いません', args[0], `${x.type.types.length < want.length ? 'not enough' : 'too many'} return values`);
        x.type.types.forEach((t, i) => this.assignTypes(t, want[i], args[0], 'return statement'));
        s.tuple = true;
        return;
      }
      throw this.error(`return の後に、返す値を ${want.length} 個書きます`, args[0], `not enough return values\n\thave (${this.haveTypes([x])})\n\twant (${want.map(t => typeString(t)).join(', ')})`);
    }
    const xs = args.map(a => { const x = this.expr(a, env); this.single(x, a); return x; });
    if (xs.length !== want.length) {
      const more = xs.length > want.length;
      throw this.error(want.length === 0 ? 'この関数は値を返しません（return の後に値は書けません）' : `return の後には、返す値を ${want.length} 個書きます`, more ? args[want.length] : args[0],
        `${more ? 'too many' : 'not enough'} return values\n\thave (${this.haveTypes(xs)})\n\twant (${want.map(t => typeString(t)).join(', ')})`);
    }
    xs.forEach((x, i) => this.assign(x, want[i], 'return statement'));
  }

  /** have (number, string) の書き方（型の決まっていない定数は number などと書く） */
  haveTypes(xs) {
    return xs.map(x => (isUntyped(x.type) ? (x.type.cls === 'int' || x.type.cls === 'float' ? 'number' : x.type.cls === 'nil' ? 'nil' : x.type.cls) : typeString(x.type))).join(', ');
  }

  // ── 代入できるか ──

  /** 値 x を型 t の場所に入れられるか（入れられれば、型の決まっていない定数の型を決め、インターフェースに入れる印を付ける） */
  assign(x, t, context) {
    if (x.mode === 'invalid' || !t || t === T.invalid || x.type === T.invalid) return;
    const node = x.node;
    if (x.mode === 'nil') {
      if (!isNillable(t)) throw this.error(`${typeString(t)} の場所に nil は入れられません`, node, `cannot use nil as ${typeString(t)} value in ${context}`);
      node.gtype = t;
      node.constValue = null;
      return;
    }
    if (isUntyped(x.type)) {
      if (isIface(t)) {
        // 本物は、定数の型を先に決めて（1 なら int）から、メソッドが足りるかを調べる
        if (under(t).methods.length) throw this.notImplement({ ...x, type: defaultType(x.type) }, t, context, missingMethod(defaultType(x.type), t));
        this.convertUntyped(x, defaultType(x.type), context);
        node.box = true;
        return;
      }
      this.convertUntypedOr(x, t, (why) => this.error(`${exprString(node)} は ${typeString(t)} の場所に入れられません${why === 'overflows' ? `（${typeString(t)} の範囲に入りません）` : why === 'truncated' ? '（小数を整数の場所に入れることはできません）' : ''}`, node,
        `cannot use ${exprString(node)} (${this.desc(x)}) as ${typeString(t)} value in ${context}${why ? ` (${why})` : ''}`));
      return;
    }
    if (this.assignableTo(x.type, t)) {
      if (isIface(t) && !isIface(x.type)) node.box = true;
      return;
    }
    if (isIface(t) && !isIface(x.type)) throw this.notImplement(x, t, context, missingMethod(x.type, t));
    // 本物は、インターフェースの値を、そのインターフェースを満たす型の場所に入れようとしたとき、型アサーションが要ると添える
    if (isIface(x.type) && !isIface(t) && !missingMethod(t, x.type)) {
      throw this.error(`${exprString(node)}（${typeString(x.type)}）は ${typeString(t)} の場所にそのままは入れられません（${exprString(node)}.(${typeString(t)}) のように型アサーションで取り出します）`, node,
        `cannot use ${exprString(node)} (${this.desc(x)}) as ${typeString(t)} value in ${context}: need type assertion`);
    }
    throw this.error(`${exprString(node)}（${typeString(x.type)}）は ${typeString(t)} の場所に入れられません（型が違います）`, node,
      `cannot use ${exprString(node)} (${this.desc(x)}) as ${typeString(t)} value in ${context}`);
  }

  notImplement(x, t, context, miss) {
    const node = x.node;
    const ja = miss?.wrongType
      ? `${typeString(x.type)} ${missJa(miss)}ので、${typeString(t)} の場所に入れられません`
      : `${typeString(x.type)} は ${typeString(t)} のメソッド ${miss?.name} を持っていません${miss?.ptrRecv ? `（${miss.name} はポインタのレシーバのメソッドなので、&${exprString(node)} を渡します）` : ''}`;
    return this.error(ja, node,
      `cannot use ${exprString(node)} (${this.desc(x)}) as ${typeString(t)} value in ${context}: ${typeString(x.type)} does not implement ${typeString(t)} (${missDetail(miss)}`);
  }

  /** 型 from の値を型 to の場所に入れられるか（型だけで） */
  assignableTo(from, to) {
    if (identical(from, to)) return true;
    if ((from.kind !== 'named' || to.kind !== 'named') && identical(under(from), under(to)) && !isIface(to) && !(from.kind === 'basic' || to.kind === 'basic')) return true;
    if (isIface(to)) return isIface(from) ? !missingMethod(from, to) : !missingMethod(from, to);
    // 向きのないチャネルは、要素の型が同じ向きのあるチャネルの場所に入れられる（どちらかが名前のない型なら）
    if (isChan(from) && isChan(to) && under(from).dir === 'both' && identical(under(from).elem, under(to).elem) && (from.kind !== 'named' || to.kind !== 'named')) return true;
    return false;
  }

  /** 複数の戻り値の 1 つ（型だけ）を入れる。index があれば、本物と同じく「2nd function result」と書く */
  assignTypes(from, to, node, context, index = null) {
    if (!to || from === T.invalid) return;
    if (!this.assignableTo(from, to)) {
      const what = index === null || node.type !== 'CallExpression' ? exprString(node) : `${ordinal(index + 1)} function result`;
      throw this.error(`${typeString(from)} の値は ${typeString(to)} の場所に入れられません`, node, `cannot use ${what} (value of type ${typeString(from)}) as ${typeString(to)} value in ${context}`);
    }
    if (isIface(to) && !isIface(from)) (node.boxResults ??= new Set()).add(to);
  }

  // ── 定数の型 ──

  /** 型の決まっていない値 x の型を t に決める（入らなければエラー） */
  convertUntyped(x, t, context) {
    this.convertUntypedOr(x, t, (why) => this.error(`${exprString(x.node)} は ${typeString(t)} にできません`, x.node,
      `cannot use ${exprString(x.node)} (${this.desc(x)}) as ${typeString(t)} value in ${context}${why ? ` (${why})` : ''}`));
  }

  convertUntypedOr(x, t, fail) {
    if (!isUntyped(x.type)) return;
    const node = x.node;
    if (isIface(t) && x.mode !== 'nil') {
      // インターフェースへ：既定の型にしてから入れる（x == 42 の 42 は int）
      this.convertUntypedOr(x, defaultType(x.type), fail);
      node.box = true;
      return;
    }
    if (x.mode === 'nil') {
      if (!isNillable(t)) throw fail(null);
      node.gtype = t; node.constValue = null; x.type = t;
      return;
    }
    if (x.mode !== 'const' && isNumeric(x.type)) {
      // 型の決まっていないシフト（1 << i）と、それを含む式：左の定数まで、決まった型 t にする
      const ops = node.lazyOps;
      if (ops.shift && !isInteger(t)) {
        if (!isNumeric(t)) throw fail(null);
        const a = ops.list[0];
        throw this.error(`シフトは整数にだけ使えます（${exprString(a.node)} は、ここでは ${typeString(t)} になります）`, a.node, `invalid operation: shifted operand ${exprString(a.node)} (type ${typeString(t)}) must be integer`);
      }
      // 中の定数が t に入らないときは、本物と同じくその定数を指す（256 (untyped int constant) overflows uint8）
      for (const o of ops.list) {
        this.convertUntypedOr(o, t, (why) => (o.mode === 'const' && (why === 'overflows' || why === 'truncated') ? this.constConvError(o, t, why) : fail(why)));
      }
      node.gtype = t;
      x.type = t;
      return;
    }
    if (x.mode !== 'const') {
      // 比べた結果（型の決まっていない bool）
      if (!isBoolean(t)) throw fail(null);
      setUntypedBool(node, t);
      x.type = t;
      return;
    }
    const r = representable(x.val, x.type, t);
    if (!r.ok) throw fail(r.why);
    x.type = t;
    x.val = r.val;
    node.gtype = t;
    node.constValue = runtimeValue(r.val, t);
  }

  // ── 式 ──

  /** 値が 1 つの式か（複数の値・値のない呼び出しはエラー） */
  single(x, node) {
    if (x.mode === 'novalue') throw this.error(`${exprString(node)} は値を返しません`, node, `${exprString(node)} (no value) used as value`);
    if (x.type?.kind === 'tuple') throw this.error(`${exprString(node)} は値を ${x.type.types.length} 個返します（ここには 1 つだけ書けます）`, node, `multiple-value ${exprString(node)} (value of type ${typeString(x.type)}) in single-value context`);
    if (x.mode === 'type') throw this.error(`${exprString(node)} は型です（値ではありません）`, node, `${exprString(node)} (type) is not an expression`);
    if (x.mode === 'builtin') throw this.error(`${exprString(node)} は呼び出して使います`, node, `${exprString(node)} (built-in) must be called`);
    if (x.mode === 'pkg') throw this.error(`パッケージ ${exprString(node)} は値として使えません`, node, `use of package ${exprString(node)} not in selector`);
  }

  /** 値の説明（本物のエラーの文面の (variable of type int)・(untyped int constant)） */
  desc(x) {
    switch (x.mode) {
      case 'const':
        if (isUntyped(x.type)) {
          // 本物（types2 の operand）は、式の書き方が値と同じなら値を繰り返さない（1・true・-1）
          const lit = x.node.type === 'Literal' || (x.node.type === 'Identifier' && ['true', 'false'].includes(x.node.name)) || exprString(x.node) === String(constString(x.val, x.type)) ? '' : ` ${constString(x.val, x.type)}`;
          return `${x.type.name} constant${lit}`;
        }
        // 本物と同じく、リテラル（1）は値を繰り返さない（constant of type int）
        return x.node.type === 'Literal' ? `constant of ${typeDesc(x.type)}` : `constant ${constString(x.val, x.type)} of ${typeDesc(x.type)}`;
      case 'var': case 'mapindex':
        return x.node.type === 'Identifier' ? `variable of ${typeDesc(x.type)}` : `variable of ${typeDesc(x.type)}`;
      case 'nil': return 'untyped nil';
      case 'novalue': return 'no value';
    }
    if (isUntyped(x.type)) return `${x.type.name} value`;
    return `value of ${typeDesc(x.type)}`;
  }

  /**
   * 式を検査して、値の情報を返す。
   * @returns {{ mode: 'value'|'var'|'mapindex'|'const'|'type'|'builtin'|'pkg'|'nil'|'novalue'|'invalid', type, val?, node }}
   */
  expr(n, env, opts = {}) {
    const x = this.expr0(n, env, opts);
    x.node = n;
    if (x.type && x.mode !== 'type') n.gtype = x.type;
    if (x.mode === 'const' && !isUntyped(x.type)) n.constValue = runtimeValue(x.val, x.type);
    // 型の決まっていない bool・文字列の定数は、評価器での値の形が型によらないので、すぐに値を置く
    // （7 == 4 && f() の 7 == 4 は、定数でない && の中で型が決まらないまま残る）
    if (x.mode === 'const' && (x.type === U.bool || x.type === U.string)) n.constValue = x.val;
    return x;
  }

  expr0(n, env, opts) {
    switch (n.type) {
      case 'Literal': {
        switch (n.kind) {
          case 'int': return { mode: 'const', type: U.int, val: n.value };
          case 'float': return { mode: 'const', type: U.float, val: Rat.parse(n.raw) };
          case 'rune': return { mode: 'const', type: U.rune, val: n.value };
          case 'string': return { mode: 'const', type: U.string, val: n.value };
        }
        break;
      }
      case 'Identifier': return this.ident(n, env, opts);
      case 'BinaryExpression': case 'LogicalExpression': return this.binary(n, env);
      case 'UnaryExpression': return this.unary(n, env);
      case 'CallExpression': return this.call(n, env, opts);
      case 'MemberExpression': return n.computed ? this.index(n, env, opts) : this.selector(n, env, opts);
      case 'SliceExpression': return this.sliceExpr(n, env);
      case 'CompositeLiteral': return this.composite(n, env, opts.elemType ?? null);
      case 'FunctionExpression': {
        const sig = this.signature(n.params, n.results, env);
        n.sig = sig;
        this.funcBody(n, sig, env);
        return { mode: 'value', type: sig.type };
      }
      case 'TypeAssertion': {
        const x = this.expr(n.expression, env);
        this.single(x, n.expression);
        if (!isIface(x.type)) throw this.error(`${exprString(n.expression)} はインターフェースではありません（型アサーションはインターフェースの値にだけ使えます）`, n.expression, `invalid operation: ${exprString(n.expression)} (${this.desc(x)}) is not an interface`);
        const t = this.resolveType(n.typeExpr, env);
        n.assertType = t;
        if (!isIface(t)) {
          const miss = missingMethod(t, x.type);
          if (miss) throw this.error(miss.wrongType ? `${typeString(t)} ${missJa(miss)}ので、${typeString(x.type)} の値を ${typeString(t)} として取り出せません` : `${typeString(t)} は ${typeString(x.type)} のメソッド ${miss.name} を持っていません`, n.typeExpr, `impossible type assertion: ${exprString(n)}\n\t${typeString(t)} does not implement ${typeString(x.type)} (${missDetail(miss)}`);
        }
        return { mode: 'value', type: t };
      }
      case 'TypeExpr': return { mode: 'type', type: this.resolveType(n, env) };
    }
    throw new GoUnsupportedError(`式（${n.type}）`, n.loc, `expression (${n.type})`);
  }

  ident(n, env, opts) {
    if (n.name === '_') throw this.error('_ は値として使えません', n, 'cannot use _ as value or type');
    const e = env.lookup(n.name) ?? (this.imports.get(n.name) ?? null);
    if (!e) {
      // パッケージを別名で import したのに、もとの名前で書いた（import str "strings" で strings.ToUpper）
      const alias = [...this.imports.values()].find(i => pkgName(i.path) === n.name);
      if (alias) throw this.error(`${n.name} が見つかりません（"${alias.path}" は別名 ${alias.name} で import しています。${alias.name}.… と書きます）`, n, `undefined: ${n.name}`);
      if (n.name === 'init') throw this.error('init 関数は、main の前に自動で呼ばれます。プログラムの中から呼んだり、値として使ったりはできません', n, 'undefined: init');
      throw this.error(`${n.name} が見つかりません（宣言していない名前です）`, n, `undefined: ${n.name}`);
    }
    n.ref = e;
    switch (e.kind) {
      case 'var':
        if (!opts.lhs) e.used = true;
        // クロージャが取り込んだ変数（外の関数の変数）
        if (e.fnNode && this.fnNode && e.fnNode !== this.fnNode) {
          for (let f = this.fnNode; f && f !== e.fnNode; f = f.outerFn) (f.captures ??= new Set()).add(n.name);
        }
        return { mode: 'var', type: e.type };
      case 'const': return { mode: 'const', type: e.type, val: e.val };
      case 'iota':
        if (this.iota === undefined) throw this.error('iota は const の宣言の中でだけ使えます', n, 'cannot use iota outside constant declaration');
        return { mode: 'const', type: U.int, val: this.iota };
      case 'type':
        if (e.unsupported) throw new GoUnsupportedError(`型 ${n.name}`, n.loc, `type ${n.name}`);
        if (!e.type) this.resolveTypeDecl(e.decl, env);
        return { mode: 'type', type: e.type };
      case 'func':
        if (e.generic && n.typeArgs?.length) return this.genericValue(n, e, env);
        if (e.generic) throw this.error(`総称関数 ${n.name} は、型引数が決まらないので値としては使えません（呼び出すか、${n.name}[int] のように型引数を書きます）`, n, `cannot use generic function ${n.name} without instantiation`);
        return { mode: 'value', type: e.type };
      case 'builtin':
        if (e.unsupported) throw new GoUnsupportedError(`組み込みの関数 ${n.name}（複素数）`, n.loc, `builtin ${n.name} (complex numbers)`);
        return { mode: 'builtin', type: null };
      case 'nil': return { mode: 'nil', type: U.nil };
      // セレクタの外の fmt は、本物（types2）と同じく「使った」と数えない（x := fmt だけなら imported and not used も出る）
      case 'pkg': return { mode: 'pkg', type: null };
    }
    throw this.error(`${n.name} は使えません`, n, `undefined: ${n.name}`);
  }

  // ── 演算子 ──

  binary(n, env) {
    const op = n.operator;
    const a = this.expr(n.left, env);
    const b = this.expr(n.right, env);
    this.single(a, n.left);
    this.single(b, n.right);
    return this.binaryTypes(op, a, b, n, n.left, n.right);
  }

  /** 2 項演算の型と定数の畳み込み（x op= y の検査でも使う） */
  binaryTypes(op, a, b, n, ln, rn) {
    const shift = op === '<<' || op === '>>';
    const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(op);
    if (shift) return this.shiftTypes(op, a, b, n);
    if ((a.type?.typeParam || b.type?.typeParam) && a.mode !== 'nil' && b.mode !== 'nil') return this.typeParamBinary(op, a, b, n, cmp);
    // 片方が型の決まっていない値なら、もう片方の型に合わせる
    if (a.mode === 'nil' || b.mode === 'nil') {
      if (!cmp || (op !== '==' && op !== '!=')) throw this.error('nil は == か != でだけ比べられます', n, `invalid operation: operator ${op} not defined on nil`);
      const other = a.mode === 'nil' ? b : a;
      if (other.mode === 'nil') throw this.error('nil どうしは比べられません', n, `invalid operation: ${exprString(n)} (operator ${op} not defined on nil)`);
      if (!isNillable(other.type)) {
        throw this.error(`${typeString(other.type)} の値は nil と比べられません`, n, `invalid operation: ${exprString(n)} (mismatched types ${a.mode === 'nil' ? 'untyped nil' : typeString(a.type)} and ${b.mode === 'nil' ? 'untyped nil' : typeString(b.type)})`);
      }
      const nil = a.mode === 'nil' ? a : b;
      nil.node.gtype = other.type;
      nil.node.constValue = null;
      n.cmpType = other.type;
      n.nilCompare = true;
      return { mode: 'value', type: U.bool };
    }
    const mismatch = () => this.error(`${op} の両側の型が違います（${typeString(a.type)} と ${typeString(b.type)}）`, n,
      `invalid operation: ${exprString(n)} (mismatched types ${typeString(a.type)} and ${typeString(b.type)})`);
    // インターフェースと型の決まっていない数の定数（v + 1）：本物（types2）は数の定数を既定の型にせず、
    // untyped int のまま「型が違う」と言う。空のインターフェース（any）と比べるときだけ、既定の型にして比べる
    const ifaceNum = (x, o) => x.mode === 'const' && isUntyped(x.type) && isNumeric(x.type) && isIface(o.type)
      && !(cmp && !under(o.type).methods.length);
    if (ifaceNum(a, b) || ifaceNum(b, a)) throw mismatch();
    // メソッドを持つインターフェースと型の決まっていない文字列・真偽の定数（e + "a"・e == true）：
    // 本物（types2）は定数をインターフェースの型に変換しようとして、変換できないと言う（型は中身の interface{…} で書く）
    const ifaceConst = (x, o) => x.mode === 'const' && isUntyped(x.type) && !isNumeric(x.type) && isIface(o.type) && under(o.type).methods.length > 0;
    for (const [x, o] of [[a, b], [b, a]]) {
      if (ifaceConst(x, o)) {
        throw this.error(`${exprString(x.node)} は ${typeString(o.type)} の値に変換できません（${typeString(o.type)} はメソッドを持つインターフェースで、${isString(x.type) ? '文字列' : '真偽'}の定数はその値になれません）`, x.node,
          `cannot convert ${exprString(x.node)} (${this.desc(x)}) to type ${typeString(under(o.type))}`);
      }
    }
    // インターフェースの値は大小を比べられない（v < 1・v < w）
    const ifaceOrder = () => this.error(`${op} で大小を比べられるのは数と文字列です（インターフェースの値は == か != でだけ比べられます）`, n,
      `invalid operation: ${exprString(n)} (operator ${op} not defined on interface)`);
    if (isUntyped(a.type) && !isUntyped(b.type)) this.convertUntypedOr(a, b.type, (why) => (why === 'overflows' || why === 'truncated' ? this.constConvError(a, b.type, why) : mismatch()));
    else if (!isUntyped(a.type) && isUntyped(b.type)) this.convertUntypedOr(b, a.type, (why) => (why === 'overflows' || why === 'truncated' ? this.constConvError(b, a.type, why) : mismatch()));
    let t;
    if (isUntyped(a.type) && isUntyped(b.type)) {
      // どちらも型の決まっていない定数（か比べた結果）
      if (a.type.cls !== b.type.cls && !(isNumeric(a.type) && isNumeric(b.type))) throw mismatch();
      const rank = { int: 0, rune: 1, float: 2 };
      t = isNumeric(a.type) ? ([a.type, b.type].sort((p, q) => rank[p.name.split(' ')[1]] - rank[q.name.split(' ')[1]])[1]) : a.type;
    } else {
      if (!identical(a.type, b.type)) {
        if (cmp && (isIface(a.type) || isIface(b.type)) && (this.assignableTo(a.type, b.type) || this.assignableTo(b.type, a.type))) {
          // インターフェースと具体的な型の比較
          if (op !== '==' && op !== '!=') throw ifaceOrder();
          const it = isIface(a.type) ? a.type : b.type;
          const other = isIface(a.type) ? b : a;
          if (!isIface(other.type)) other.node.box = true;
          n.cmpType = it;
          return { mode: 'value', type: U.bool };
        }
        throw mismatch();
      }
      t = a.type;
    }
    // 演算子が使える型か
    const ok = op === '&&' || op === '||' ? isBoolean(t) : cmp
      ? (op === '==' || op === '!=' ? comparable(t) : (isNumeric(t) || isString(t)))
      : op === '+' ? (isNumeric(t) || isString(t))
        : ['-', '*', '/'].includes(op) ? isNumeric(t)
          : isInteger(t);   // % & | ^ &^
    if (!ok) {
      if (cmp && (op === '==' || op === '!=') && !comparable(t)) {
        const what = isSlice(t) ? 'slice' : isMap(t) ? 'map' : isFunc(t) ? 'func' : null;
        throw this.error(`${typeString(t)} の値は == で比べられません${what ? `（${what === 'slice' ? 'スライス' : what === 'map' ? 'map' : '関数'}は nil とだけ比べられます）` : ''}`, n,
          what ? `invalid operation: ${exprString(n)} (${what} can only be compared to nil)` : `invalid operation: ${exprString(n)} (${typeString(t)} cannot be compared)`);
      }
      if (cmp && isIface(t)) throw ifaceOrder();
      // チャネルは == と != でだけ比べられる（本物は、大小の比べで種類を書く）
      if (cmp && isChan(t)) throw this.error(`チャネルは ${op} で比べられません（== と != だけが使えます）`, n, `invalid operation: ${exprString(n)} (operator ${op} not defined on chan)`);
      throw this.error(`${op} は ${typeString(t)} の値には使えません`, n, `invalid operation: operator ${op} not defined on ${exprString(a.node)} (${this.desc(a)})`);
    }
    // 定数の畳み込み
    if (a.mode === 'const' && b.mode === 'const') {
      if ((op === '/' || op === '%') && Number(b.val) === 0 && isNumeric(t) && (isInteger(t) || isUntyped(t) && t.cls === 'int' || op === '%' || !isFloat(b.type))) {
        throw this.error('0 で割っています', n, 'invalid operation: division by zero');
      }
      if (op === '/' && isFloat(t) && Number(b.val) === 0) throw this.error('0 で割っています', n, 'invalid operation: division by zero');
      const v = foldBinary(op, a.val, b.val, t);
      if (cmp) return { mode: 'const', type: U.bool, val: v };
      if (!isUntyped(t)) {
        const r = representable(v, isInteger(t) ? U.int : U.float, t);
        if (!r.ok) throw this.error(`定数 ${exprString(n)} の値 ${constString(v, t)} は ${typeString(t)} の範囲に入りません`, n, `${exprString(n)} (constant ${constString(v, U.int)} of type ${typeString(t)}) overflows ${typeString(t)}`);
        return { mode: 'const', type: t, val: r.val };
      }
      return { mode: 'const', type: t, val: v };
    }
    if ((op === '/' || op === '%') && b.mode === 'const' && isInteger(t) && Number(b.val) === 0) {
      throw this.error('0 で割っています', n, 'invalid operation: division by zero');
    }
    // 型の決まっていない値が残っていれば、既定の型にする（1.5 + x の x が untyped のときはない）
    if ((op === '&&' || op === '||') && isUntyped(t)) return { mode: 'value', type: U.bool };
    if (isUntyped(t) && !cmp && isNumeric(t)) {
      // 型の決まっていないシフトを含む式（1<<i | 1<<j・1<<i + 1）：型は使われる所で決まる
      n.lazyOps = { list: [a, b] };
      return { mode: 'value', type: t };
    }
    if (isUntyped(t) && !cmp) {
      const dt = defaultType(t);
      this.convertUntyped(a, dt, 'expression');
      this.convertUntyped(b, dt, 'expression');
      t = dt;
    }
    if (cmp) {
      if (isUntyped(a.type)) this.convertUntyped(a, defaultType(a.type), 'comparison');
      if (isUntyped(b.type)) this.convertUntyped(b, defaultType(b.type), 'comparison');
      n.cmpType = a.type;
      return { mode: 'value', type: U.bool };
    }
    return { mode: 'value', type: t };
  }

  constConvError(x, t, why) {
    if (why === 'truncated') return this.error(`${exprString(x.node)} は小数部があるので ${typeString(t)} にできません`, x.node, `${exprString(x.node)} (${this.desc(x)}) truncated to ${typeString(t)}`);
    return this.error(`${exprString(x.node)} は ${typeString(t)} の範囲に入りません`, x.node, `${exprString(x.node)} (${this.desc(x)}) overflows ${typeString(t)}`);
  }

  shiftTypes(op, a, b, n) {
    if (!isInteger(b.type) && !(isUntyped(b.type) && b.mode === 'const' && Number.isInteger(Number(b.val)))) {
      throw this.error('シフトの幅には整数を書きます', n.right ?? n, `invalid operation: shift count ${exprString(b.node)} (${this.desc(b)}) must be integer`);
    }
    if (b.mode === 'const') {
      if (Number(b.val) < 0) throw this.error('シフトの幅が負の数です', b.node, `invalid shift count ${exprString(b.node)} (${this.desc(b)})`);
      if (isUntyped(b.type)) this.convertUntyped(b, T.uint, 'shift');
    } else if (isUntyped(b.type)) this.convertUntyped(b, T.int, 'shift');
    if (a.mode === 'const' && b.mode === 'const') {
      if (!isInteger(a.type) && !(isUntyped(a.type) && Number.isInteger(Number(a.val)))) throw this.error('シフトは整数にだけ使えます', n, `invalid operation: shifted operand ${exprString(a.node)} (${this.desc(a)}) must be integer`);
      const v = op === '<<' ? toBig(a.val) << toBig(b.val) : toBig(a.val) >> toBig(b.val);
      const t = isUntyped(a.type) ? U.int : a.type;
      if (!isUntyped(t)) {
        const r = representable(v, U.int, t);
        if (!r.ok) throw this.error(`定数 ${exprString(n)} は ${typeString(t)} の範囲に入りません`, n, `${exprString(n)} (constant ${v} of type ${typeString(t)}) overflows ${typeString(t)}`);
      }
      return { mode: 'const', type: t, val: v };
    }
    // 定数でないシフトの左が型の決まっていない整数の定数（1 << i）：型は、シフトの式を左の値だけに置き換えたときの型になる
    // （Go の仕様。m |= 1 << i の 1 は m の型、var f float64 = 1 << i の 1 は float64 でエラー）。使われる所で決める（台帳 XR-071）
    if (a.mode === 'const' && isUntyped(a.type) && !(isNumeric(a.type) && Number.isInteger(Number(a.val)))) {
      throw this.error('シフトは整数にだけ使えます', n, `invalid operation: shifted operand ${exprString(a.node)} (${this.desc(a)}) must be integer`);
    }
    if (isUntyped(a.type) && a.type.cls === 'int' && n.type === 'BinaryExpression') {
      n.lazyOps = { shift: true, list: [a] };
      return { mode: 'value', type: a.type };
    }
    if (isUntyped(a.type)) this.convertUntyped(a, T.int, 'shift');
    if (!isInteger(a.type)) throw this.error('シフトは整数にだけ使えます', n, `invalid operation: shifted operand ${exprString(a.node)} (${this.desc(a)}) must be integer`);
    return { mode: 'value', type: a.type };
  }

  unary(n, env) {
    const op = n.operator;
    if (op === '&') {
      const arg = n.argument;
      if (arg.type === 'CompositeLiteral') {
        const x = this.expr(arg, env);
        n.heapLiteral = true;
        return { mode: 'value', type: pointerTo(x.type) };
      }
      const x = this.expr(arg, env);
      this.single(x, arg);
      if (x.mode !== 'var') throw this.error(`${exprString(arg)} のアドレスは取れません（& は変数・配列の要素・フィールドに使います）`, n, `invalid operation: cannot take address of ${exprString(arg)} (${this.desc(x)})`);
      this.markAddressTaken(arg);
      return { mode: 'value', type: pointerTo(x.type) };
    }
    const x = this.expr(n.argument, env);
    if (op === '*' && x.mode === 'type') return { mode: 'type', type: pointerTo(x.type) };
    this.single(x, n.argument);
    if (op === '<-') {
      // 受信 <-ch：向きと型を調べる
      const u = under(x.type);
      if (u?.kind !== 'chan') throw this.error(`${exprString(n.argument)} はチャネルではないので、<- で受け取れません`, n.argument, `invalid operation: cannot receive from non-channel ${typeString(u)} ${exprString(n.argument)} (${this.desc(x)})`);
      if (u.dir === 'send') throw this.error(`${exprString(n.argument)} は送るだけのチャネル（${typeString(x.type)}）なので、受け取れません`, n.argument, `invalid operation: cannot receive from send-only channel ${typeString(u)} ${exprString(n.argument)} (${this.desc(x)})`);
      return { mode: 'value', type: u.elem };
    }
    if (op === '*') {
      if (x.mode === 'nil') throw this.error('nil の指す先は読めません', n, 'invalid operation: cannot indirect nil');
      if (!isPointer(x.type)) throw this.error(`${exprString(n.argument)} はポインタではありません（* はポインタの指す先を読みます）`, n, `invalid operation: cannot indirect ${exprString(n.argument)} (${this.desc(x)})`);
      return { mode: 'var', type: under(x.type).elem };
    }
    const ok = op === '!' ? isBoolean(x.type) : op === '^' ? isInteger(x.type) : isNumeric(x.type);
    if (!ok) throw this.error(`${op} は ${typeString(x.type)} の値には使えません`, n, `invalid operation: operator ${op} not defined on ${exprString(n.argument)} (${this.desc(x)})`);
    if (x.mode === 'const') {
      let v;
      if (op === '!') v = !x.val;
      else if (op === '-') v = isRat(x.val) ? x.val.neg() : -x.val;
      else if (op === '+') v = x.val;
      else v = isUntyped(x.type) || under(x.type).signed ? ~toBig(x.val) : BigInt.asUintN(under(x.type).bits, ~toBig(x.val));
      if (!isUntyped(x.type) && op === '-') {
        const r = representable(v, isInteger(x.type) ? U.int : U.float, x.type);
        if (!r.ok) throw this.error(`定数 ${exprString(n)} は ${typeString(x.type)} の範囲に入りません`, n, `${exprString(n)} (constant ${v} of type ${typeString(x.type)}) overflows ${typeString(x.type)}`);
      }
      return { mode: 'const', type: x.type, val: v };
    }
    if (op === '!' && isUntyped(x.type)) return { mode: 'value', type: U.bool };
    if (isUntyped(x.type)) n.lazyOps = { list: [x] };   // ^(1 << i)・-(1 << i)：型は使われる所で決まる
    return { mode: 'value', type: x.type };
  }

  /** &x を取った変数（評価器が、変数を指すポインタを作る） */
  markAddressTaken(node) {
    if (node.type === 'Identifier' && node.ref?.kind === 'var') node.ref.addressTaken = true;
  }

  // ── セレクタ・添字 ──

  selector(n, env, opts) {
    const name = n.property.name;
    // パッケージの関数・定数（fmt.Println）
    if (n.object.type === 'Identifier') {
      const e = env.lookup(n.object.name) ?? this.imports.get(n.object.name);
      if (e?.kind === 'pkg') {
        e.used = true;
        n.object.ref = e;
        const m = PACKAGES[e.path][name];
        if (!m && STD_MEMBERS[e.path]?.includes(name)) throw new GoUnsupportedError(`${e.name}.${name}`, n.property.loc, `${e.name}.${name}`);
        if (!m) throw this.error(`パッケージ ${e.name} に ${name} はありません`, n.property, `undefined: ${e.name}.${name}`);
        n.pkgMember = `${e.path}.${name}`;
        if (m.isType) return { mode: 'type', type: m.type };
        if (m.pkgVar) { n.pkgVar = n.pkgMember; return { mode: 'value', type: m.type }; }   // os.Stdin
        if (m.const) {
          if (m.kind === 'float') return { mode: 'const', type: U.float, val: Rat.parse(m.value) };
          return { mode: 'const', type: m.type ?? U.int, val: m.value };   // 型の付いた定数（time.Millisecond は time.Duration）
        }
        if (m.generic) {
          if (!opts.callee) throw this.error(`総称関数 ${e.name}.${name} は、型引数が決まらないので値としては使えません（呼び出して使います）`, n, `cannot use generic function ${e.name}.${name} without instantiation`);
          return { mode: 'value', type: null, pkgFunc: n.pkgMember, pkgGeneric: m, pkgName: `${e.name}.${name}` };
        }
        if (!opts.callee) n.pkgFuncValue = n.pkgMember;   // 呼ばずに使う（sc.Split(bufio.ScanWords)）
        return { mode: 'value', type: m.type, pkgFunc: n.pkgMember };
      }
    }
    const x = this.expr(n.object, env);
    if (x.mode === 'type') return this.methodExpr(n, x.type);
    this.single(x, n.object);
    const t = x.type;
    const m = lookupMember(t, name);
    if (!m || m.kind === 'ambiguous') {
      if (isPointer(t) && isPointer(under(t).elem)) {
        throw this.error(`${exprString(n)} は使えません（ポインタのポインタ）`, n.property, `${exprString(n)} undefined (type ${typeString(t)} has no field or method ${name})`);
      }
      stdMethodUnsupported(t, name, n.property);
      throw this.error(`${typeString(t)} には ${name} というフィールドもメソッドもありません`, n.property, `${exprString(n)} undefined (type ${typeString(t)} has no field or method ${name})`);
    }
    if (m.kind === 'field') {
      if (unexportedPkgField(t, name)) {
        // 本物（types2 の lookupError）は、大文字と小文字を区別せずに探し直し、メソッドを先に見つける（list.List の len と Len）
        const base = isPointer(t) ? under(t).elem : t;
        const other = [...(base.methods?.keys() ?? [])].find(k => k.toLowerCase() === name.toLowerCase());
        if (other) {
          throw this.error(`${name} は ${typeString(base).split('.')[0]} パッケージの中だけで使うフィールドです。メソッド ${other}() を使います`, n.property,
            `${exprString(n)} undefined (type ${typeString(t)} has no field or method ${name}, but does have method ${other})`);
        }
        throw this.error(`${name} は ${typeString(under(t).elem ?? t).split('.')[0]} パッケージの中だけで使うフィールドです（小文字で始まる名前は、パッケージの外からは使えません）`, n.property,
          `${exprString(n)} undefined (cannot refer to unexported field ${name})`);
      }
      n.fieldPath = m.path;
      // 変数（の中）のフィールド・ポインタの先のフィールドは、代入できる
      const mode = x.mode === 'var' || isPointer(t) ? 'var' : 'value';
      if (x.mode === 'var' && n.object.type === 'Identifier' && opts.lhs && n.object.ref?.kind === 'var') n.object.ref.used = true;
      return { mode, type: m.type };
    }
    // メソッド。呼ばずに使うと「メソッドの値」（レシーバを決めた関数の値。評価したときにレシーバを写すか、ポインタを覚える）
    n.method = m;
    if (m.method?.native && !opts.callee) {
      throw new GoUnsupportedError(`${typeString(m.recvType)} のメソッドを呼ばずに使うこと（メソッドの値）`, n.loc, `method value ${exprString(n)}`);
    }
    if (!opts.callee) n.methodValue = true;
    if (m.kind === 'method' && m.ptrRecv) {
      // ポインタのレシーバのメソッド：レシーバが値なら & を取る（取れる値でなければエラー）。
      // 埋め込んだフィールドへたどる途中（外側の型そのものを含む）にポインタがあれば、その先は取れる値なので & は要らない
      // （p.M() で p が *Outer、M が埋め込んだ Inner の (*Inner).M：レシーバは &p.Inner。台帳 XR-046）
      const recvIsPtr = isPointer(this.typeAt(t, m.path))
        || m.path.some((_, i) => isPointer(this.typeAt(t, m.path.slice(0, i))));
      if (!recvIsPtr && x.mode !== 'var') {
        throw this.error(`${exprString(n.object)} のアドレスが取れないので、ポインタのレシーバのメソッド ${name} は呼べません`, n, `cannot call pointer method ${name} on ${typeString(t)}`);
      }
      n.needAddr = !recvIsPtr;
      if (n.needAddr) this.markAddressTaken(n.object);
    }
    if (n.methodValue) return { mode: 'value', type: m.method.type };
    return { mode: 'value', type: m.method.type, method: true };
  }

  /**
   * メソッドの式 T.M・(*T).M：レシーバを最初の引数に足した関数の値（func(T, 引数…) 戻り値）。
   * 値のレシーバのメソッドは T でも *T でも取れ、ポインタのレシーバのメソッドは *T からだけ取れる
   */
  methodExpr(n, t) {
    const name = n.property.name;
    if (isPointer(t) && isIface(under(t).elem)) {
      throw this.error(`${typeString(t)} はインターフェースへのポインタなので、メソッドの式は ${typeString(under(t).elem)}.${name} と書きます`, n.property,
        `${exprString(n)} undefined (type ${typeString(t)} is pointer to interface, not interface)`);
    }
    const m = lookupMember(t, name);
    if (m?.kind === 'imethod') {
      // インターフェースのメソッドの式 I.M：最初の引数（インターフェースの値）の動的な型のメソッドを呼ぶ関数の値
      const ft = under(m.method.type);
      n.methodExpr = { iface: true, method: name, name: `${typeString(t)}.${name}`, arity: ft.params.length };
      return { mode: 'value', type: funcOf([t, ...ft.params], ft.results, ft.variadic) };
    }
    if (m?.kind === 'field') {
      throw this.error(`${name} はフィールドです。型 ${typeString(t)} から取り出せるのはメソッドだけです（フィールドは値から取り出します）`, n, `operand for field selector ${name} must be value of type ${typeString(t)}`);
    }
    if (!m || m.kind !== 'method') {
      stdMethodUnsupported(t, name, n.property);
      throw this.error(`${typeString(t)} には ${name} というメソッドがありません`, n.property, `${exprString(n)} undefined (type ${typeString(t)} has no field or method ${name})`);
    }
    if (m.ptrRecv && !isPointer(t) && !isPointer(this.typeAt(t, m.path))) {
      const T0 = typeString(t);
      throw this.error(`${name} はポインタのレシーバのメソッドなので、${T0}.${name} ではなく (*${T0}).${name} と書きます`, n.property,
        `invalid method expression ${exprString(n)} (needs pointer receiver (*${T0}).${name})`);
    }
    if (m.method.native) throw new GoUnsupportedError(`${typeString(m.recvType)} のメソッドの式`, n.loc, `method expression ${exprString(n)}`);
    const ft = under(m.method.type);
    n.methodExpr = {
      decl: m.method.decl, path: m.path, ptrRecv: m.ptrRecv, viaPtr: isPointer(t),
      name: isPointer(t) ? `(*${typeString(under(t).elem)}).${name}` : `${typeString(t)}.${name}`,
      panicName: `${typeString(m.recvType, true)}.${name}`, recvTypeName: typeString(t),
    };
    return { mode: 'value', type: funcOf([t, ...ft.params], ft.results, ft.variadic) };
  }

  /** 型 t から埋め込みのフィールドの列 path をたどった型 */
  typeAt(t, path) {
    let cur = t;
    for (const name of path) {
      if (isPointer(cur)) cur = under(cur).elem;
      cur = under(cur).fields.find(f => f.name === name).type;
    }
    return cur;
  }

  index(n, env, opts) {
    // 型引数を 1 つ書いた総称関数の値 f := Max[int]：@lezer/go は添字の式と読むので、添字を型として読み直す（台帳 XR-055）
    if (n.object.type === 'Identifier' && env.lookup(n.object.name)?.generic && env.lookup(n.object.name).kind === 'func') {
      const te = exprAsType(n.property);
      if (!te) throw this.error(`${exprString(n.property)} は型ではありません（総称関数の [ ] の中には型引数を書きます）`, n.property, `${exprString(n.property)} is not a type`);
      n.object.typeArgs = [te];
      const r = this.genericValue(n.object, env.lookup(n.object.name), env);
      n.genericValue = n.object;
      return r;
    }
    // パッケージの総称関数の値 f := cmp.Compare[int]：まだ扱わない（本物は通すので「ない」とは言わない）
    if (n.object.type === 'MemberExpression' && !n.object.computed && n.object.object.type === 'Identifier') {
      const e = env.lookup(n.object.object.name) ?? this.imports.get(n.object.object.name);
      if (e?.kind === 'pkg' && PACKAGES[e.path][n.object.property.name]?.generic) {
        throw new GoUnsupportedError('型引数を書いたパッケージの総称関数を、呼び出さずに値として使うこと', n.loc, 'generic function value of a package with type arguments');
      }
    }
    const x = this.expr(n.object, env);
    this.single(x, n.object);
    let t = x.type;
    if (isPointer(t) && isArray(under(t).elem)) { t = under(t).elem; n.derefArray = true; }
    const u = under(t);
    if (u?.kind === 'map') {
      const k = this.expr(n.property, env);
      this.single(k, n.property);
      this.assign(k, u.key, 'map index');
      n.indexKind = 'map';
      return { mode: 'mapindex', type: u.elem };
    }
    const i = this.expr(n.property, env);
    this.single(i, n.property);
    if (!isInteger(i.type) && !(isUntyped(i.type) && i.mode === 'const' && Number.isInteger(Number(i.val)))) {
      if (isUntyped(i.type) && i.mode === 'const') throw this.error('添字には整数を書きます', n.property, `cannot convert ${exprString(n.property)} (${this.desc(i)}) to type int`);
      throw this.error(`添字には整数を書きます`, n.property, `invalid argument: index ${exprString(n.property)} (${this.desc(i)}) must be integer`);
    }
    if (isUntyped(i.type)) this.convertUntyped(i, T.int, 'index');
    if (i.mode === 'const' && Number(i.val) < 0) {
      throw this.error(`添字 ${exprString(n.property)} が負の数です`, n.property, `invalid argument: index ${exprString(n.property)} (constant of type int) must not be negative`);
    }
    switch (u?.kind) {
      case 'array':
        if (i.mode === 'const' && Number(i.val) >= u.len) {
          throw this.error(`添字 ${i.val} は配列の範囲（0〜${u.len - 1}）の外です`, n.property, `invalid argument: index ${i.val} out of bounds [0:${u.len}]`);
        }
        n.indexKind = 'array';
        return { mode: x.mode === 'var' || n.derefArray ? 'var' : 'value', type: u.elem };
      case 'slice':
        n.indexKind = 'slice';
        return { mode: 'var', type: u.elem };
    }
    // 文字列（型の決まっていない定数の文字列 "-0+"[d+1] も。台帳 XR-071）。定数の文字列の添字も、結果は定数ではない byte（Go の仕様）
    if (isString(t)) {
      n.indexKind = 'string';
      if (x.mode === 'const' && i.mode === 'const' && Number(i.val) >= x.val.length) {
        throw this.error(`添字 ${i.val} は文字列の範囲の外です`, n.property, `invalid argument: index ${i.val} out of bounds [0:${x.val.length}]`);
      }
      if (x.mode === 'const') this.convertUntyped(x, T.string, 'index');
      return { mode: 'value', type: T.byte };
    }
    throw this.error(`${exprString(n.object)}（${typeString(x.type)}）には添字は使えません`, n, `cannot index ${exprString(n.object)} (${this.desc(x)})`);
  }

  sliceExpr(n, env) {
    const x = this.expr(n.object, env);
    this.single(x, n.object);
    let t = x.type;
    if (isPointer(t) && isArray(under(t).elem)) { t = under(t).elem; n.derefArray = true; }
    const u = under(t);
    for (const k of ['low', 'high', 'max']) {
      if (!n[k]) continue;
      const i = this.expr(n[k], env);
      this.single(i, n[k]);
      if (!isInteger(i.type) && !(isUntyped(i.type) && i.mode === 'const')) throw this.error('スライスの範囲には整数を書きます', n[k], `invalid argument: index ${exprString(n[k])} (${this.desc(i)}) must be integer`);
      if (isUntyped(i.type)) this.convertUntyped(i, T.int, 'slice index');
      if (i.mode === 'const' && Number(i.val) < 0) throw this.error('スライスの範囲に負の数は書けません', n[k], `invalid argument: index ${exprString(n[k])} (constant of type int) must not be negative`);
    }
    if (n.low?.constValue !== undefined && n.high?.constValue !== undefined && Number(n.low.constValue) > Number(n.high.constValue)) {
      throw this.error('スライスの範囲が逆です（[low:high] は low ≦ high）', n, `invalid slice indices: ${n.high.constValue} < ${n.low.constValue}`);
    }
    if (u?.kind === 'array') {
      if (x.mode !== 'var' && !n.derefArray) throw this.error(`${exprString(n.object)} は変数ではないので、スライスにできません`, n, `invalid operation: ${exprString(n.object)} (slice of unaddressable value)`);
      this.markAddressTaken(n.object);
      n.sliceKind = 'array';
      return { mode: 'value', type: sliceOf(u.elem) };
    }
    if (u?.kind === 'slice') { n.sliceKind = 'slice'; return { mode: 'value', type: t }; }
    if (isString(t)) {
      if (n.full) throw this.error('文字列には 3 つの添字のスライスは使えません', n, `invalid operation: 3-index slice of string`);
      if (x.mode === 'const') this.convertUntyped(x, T.string, 'slice');
      n.sliceKind = 'string';
      return { mode: 'value', type: isUntyped(t) ? T.string : t };
    }
    throw this.error(`${exprString(n.object)} はスライスにできません`, n, `cannot slice ${exprString(n.object)} (${this.desc(x)})`);
  }

  // ── 複合リテラル ──

  composite(n, env, elemType) {
    let t;
    if (n.typeExpr) {
      if (n.typeExpr.kind === 'array' && !n.typeExpr.len) {
        // [...]T{…}
        const elem = this.resolveType(n.typeExpr.elem, env);
        let max = 0, idx = 0;
        for (const el of n.elements) {
          if (el.key) { const k = this.expr(el.key, env); idx = Number(k.val); }
          idx++;
          max = Math.max(max, idx);
        }
        t = arrayOf(elem, max);
      } else t = this.resolveType(n.typeExpr, env);
    } else {
      if (!elemType) throw this.error('{ … } の前に型を書きます', n, 'invalid composite literal type: missing type');
      t = elemType;
      if (isPointer(t)) { n.elidedPtr = true; t = under(t).elem; }
    }
    n.litType = t;
    const u = under(t);
    const resultType = n.elidedPtr ? elemType : t;
    switch (u?.kind) {
      case 'struct': {
        const keyed = n.elements.some(e => e.key);
        if (keyed && n.elements.some(e => !e.key)) throw this.error('フィールドの名前を書く要素と書かない要素を混ぜることはできません', n, 'mixture of field:value and value elements in struct literal');
        if (!keyed && n.elements.length && n.elements.length !== u.fields.length) {
          throw this.error(n.elements.length < u.fields.length ? `${typeString(t)} の値が足りません（フィールドは ${u.fields.length} 個です）` : `${typeString(t)} の値が多すぎます`, n.elements[Math.min(n.elements.length, u.fields.length) - 1]?.value ?? n,
            n.elements.length < u.fields.length ? `too few values in struct literal of type ${typeString(t)}` : `too many values in struct literal of type ${typeString(t)}`);
        }
        n.elements.forEach((el, i) => {
          let f;
          if (el.key) {
            if (el.key.type !== 'Identifier') throw this.error('フィールドの名前を書きます', el.key, `invalid field name ${exprString(el.key)} in struct literal`);
            f = u.fields.find(x => x.name === el.key.name);
            if (!f) throw this.error(`${typeString(t)} に ${el.key.name} というフィールドはありません`, el.key, `unknown field ${el.key.name} in struct literal of type ${typeString(t)}`);
            if (unexportedPkgField(t, f.name)) {
              throw this.error(`${f.name} は ${typeString(t).split('.')[0]} パッケージの中だけで使うフィールドです（小文字で始まる名前は、パッケージの外からは使えません）`, el.key,
                `cannot refer to unexported field ${f.name} in struct literal of type ${typeString(t)}`);
            }
            el.field = f.name;
          } else {
            f = u.fields[i];
            if (unexportedPkgField(t, f.name)) {
              throw this.error(`${f.name} は ${typeString(t).split('.')[0]} パッケージの中だけで使うフィールドなので、${typeString(t)} の値を並べて書くことはできません`, el.value,
                `implicit assignment to unexported field ${f.name} in struct literal of type ${typeString(t)}`);
            }
            el.field = f.name;
          }
          const x = this.expr(el.value, env, { elemType: f.type });
          this.single(x, el.value);
          this.assign(x, f.type, 'struct literal');
        });
        return { mode: 'value', type: resultType };
      }
      case 'array': case 'slice': {
        let idx = 0;
        for (const el of n.elements) {
          if (el.key) {
            const k = this.expr(el.key, env);
            if (k.mode !== 'const' || !Number.isInteger(Number(k.val))) throw this.error('添字には定数の整数を書きます', el.key, `index ${exprString(el.key)} must be integer constant`);
            if (isUntyped(k.type)) this.convertUntyped(k, T.int, 'index');
            idx = Number(k.val);
          }
          if (u.kind === 'array' && idx >= u.len) throw this.error(`添字 ${idx} は配列の範囲（0〜${u.len - 1}）の外です`, el.value, `index ${idx} out of bounds [0:${u.len}]`);
          el.index = idx++;
          const x = this.expr(el.value, env, { elemType: u.elem });
          this.single(x, el.value);
          this.assign(x, u.elem, `${u.kind} literal`);
        }
        n.litLen = n.elements.reduce((m, el) => Math.max(m, el.index + 1), 0);
        return { mode: 'value', type: resultType };
      }
      case 'map': {
        for (const el of n.elements) {
          if (!el.key) throw this.error('map のリテラルには、キー: 値 の形で書きます', el.value, 'missing key in map literal');
          const k = this.expr(el.key, env, { elemType: u.key });
          this.single(k, el.key);
          this.assign(k, u.key, 'map literal');
          const x = this.expr(el.value, env, { elemType: u.elem });
          this.single(x, el.value);
          this.assign(x, u.elem, 'map literal');
        }
        return { mode: 'value', type: resultType };
      }
    }
    throw this.error(`${typeString(t)} の値は { … } では作れません`, n, `invalid composite literal type ${typeString(t)}`);
  }

  // ── 呼び出し ──

  /**
   * 型引数の形に読まれた呼び出し先（s[i]・t.fs[i]）が、実は添字か：名前（パッケージ.名前なら最初の名前）が変数・定数のとき。
   * 総称関数・型・import したパッケージのときは型引数のまま
   */
  isIndexNotTypeArgs(c, env) {
    if (!c.asIndex) return false;
    const e = env.lookup(c.type === 'Identifier' ? c.name : c.name.split('.')[0]);
    return e?.kind === 'var' || e?.kind === 'const';
  }

  call(n, env, opts) {
    if (this.isIndexNotTypeArgs(n.callee, env)) n.callee = n.callee.asIndex;
    // 総称型への変換 Box[int](x)：名前が総称型なら、型引数を書いた型として読む（前は内部の誤りになった）
    if (n.callee.type === 'Identifier' && n.callee.typeArgs && env.lookup(n.callee.name)?.kind === 'type') {
      const id = n.callee;
      n.callee = { type: 'TypeExpr', kind: 'inst', name: id.name, args: id.typeArgs, loc: id.loc, end: id.end, range: id.range };
    }
    const c = n.callee;
    // 型の変換（float64(x)・[]byte(s)・Celsius(t)）
    if (c.type === 'Identifier' && env.lookup(c.name)?.generic) return this.genericCall(n, c, env.lookup(c.name).decl, env);
    let f;
    if (c.type === 'TypeExpr') f = { mode: 'type', type: this.resolveType(c, env) };
    else f = this.expr(c, env, { callee: true });
    if (f.mode === 'type') return this.conversion(n, f.type, env);
    if (f.mode === 'builtin') return this.builtinCall(n, c.name, env, opts);
    if (f.pkgGeneric) return this.pkgGenericCall(n, f, env);
    if (f.mode === 'nil') throw this.error('nil は呼び出せません', n, 'invalid operation: cannot call non-function nil');
    if (!isFunc(f.type)) throw this.error(`${exprString(c)} は関数ではないので呼び出せません`, n, `invalid operation: cannot call ${exprString(c)} (${this.desc(f)}): ${typeString(f.type)} is not a function`);
    const ft = under(f.type);
    n.callKind = f.pkgFunc ? 'pkg' : f.method ? 'method' : c.type === 'Identifier' && c.ref?.kind === 'func' ? 'func' : 'value';
    if (f.pkgFunc) n.pkgFunc = f.pkgFunc;
    this.args(n, ft, env, exprString(c));
    // Scanner の区切り方は bufio の 4 つの関数だけ（自分で書いた区切り方の関数は、評価器がまだ呼べない。変数に入れて渡したときは実行のときに断る）
    if (c.method?.method?.native === 'bufio.Scanner.Split' && isUserFunc(n.arguments[0])) throw unsupportedSplit(n.arguments[0].loc);
    return this.callResult(ft);
  }

  callResult(ft) {
    if (ft.results.length === 0) return { mode: 'novalue', type: null };
    if (ft.results.length === 1) return { mode: 'value', type: ft.results[0] };
    return { mode: 'value', type: tupleOf(ft.results) };
  }

  // ── 総称関数（ADR-007） ──

  /** 総称関数の呼び出し Max(3, 5)・Max[int](3, 5)：型引数を決め（書いていない分は引数から推論）、その型の写しを呼ぶ */
  genericCall(n, c, d, env) {
    const tps = d.tparams;
    const explicit = (c.typeArgs ?? []).map(te => this.resolveType(te, env));
    if (explicit.length > tps.length) {
      throw this.error(`${c.name} の型引数は ${tps.length} 個です（${explicit.length} 個書いています）`, c.typeArgs[tps.length], `got ${explicit.length} type arguments but want ${tps.length}`);
    }
    const xs = n.arguments.map(a => { const x = this.expr(a, env); this.single(x, a); return x; });
    const bound = new Map(tps.slice(0, explicit.length).map((tp, i) => [tp.name, explicit[i]]));
    // 型引数を書いた呼び出しは、エラーの文面で Pair[int] と書く（本物と同じ）
    const name = explicit.length ? `${c.name}[${c.typeArgs.map(te => typeExprString(te)).join(', ')}]` : c.name;
    const untyped = new Map();
    const unify = (te, x, t) => {
      if (te.kind === 'name' && tps.some(tp => tp.name === te.name)) {
        // 書いた型引数は推論しない（引数の型の誤りは、ふつうの代入の誤りとして args が知らせる）
        if (tps.findIndex(tp => tp.name === te.name) < explicit.length) return;
        if (isUntyped(t)) {
          if (x.mode === 'const') untyped.set(te.name, [...(untyped.get(te.name) ?? []), x]);
        } else if (!bound.has(te.name)) bound.set(te.name, t);
        else if (!identical(bound.get(te.name), t)) {
          throw this.error(`${c.name} の型引数 ${te.name} は ${typeString(bound.get(te.name))} に決まりましたが、${exprString(x.node)} の型は ${typeString(t)} です（同じ型の値を渡します）`, x.node,
            `in call to ${name}, type ${typeString(t)} of ${exprString(x.node)} does not match inferred type ${typeString(bound.get(te.name))} for ${te.name}`);
        }
        return;
      }
      // 総称型の実体 Pair[K, V] と Pair[string,int]：型引数どうしを合わせる
      if (te.kind === 'inst' && t?.generic?.base === te.name) { te.args.forEach((a, k) => unify(a, x, t.generic.targs[k])); return; }
      const u = under(t);
      if (te.kind === u?.kind && (te.kind === 'slice' || te.kind === 'array' || te.kind === 'pointer')) unify(te.elem, x, u.elem);
      else if (te.kind === 'map' && u?.kind === 'map') { unify(te.key, x, u.key); unify(te.elem, x, u.elem); }
      // 関数の型 func(T) U と、渡した関数（関数リテラル・strings.ToUpper など）の型：引数・結果どうしを合わせる
      else if (te.kind === 'func' && u?.kind === 'func' && te.params.length === u.params.length && te.results.length === u.results.length) {
        te.params.forEach((p, k) => unify(p.typeExpr, x, u.params[k]));
        te.results.forEach((r, k) => unify(r.typeExpr, x, u.results[k]));
      }
    };
    xs.forEach((x, i) => d.params.length && unify(d.params[Math.min(i, d.params.length - 1)].typeExpr, x, x.type));
    // 制約が ~ のない 1 つの型だけ（[T int8]）の型パラメータは、その型に決まる（定数の既定の型より先）
    for (const tp of tps) {
      const terms = under(tp.constraint).terms;
      if (!bound.has(tp.name) && terms?.length === 1 && !terms[0].tilde) bound.set(tp.name, terms[0].type);
    }
    // 型の決まっていない定数だけで決まる型パラメータ：数どうしなら大きい方の種類（int < rune < float64）の既定の型
    const rank = [U.int, U.rune, U.float];
    for (const [tpName, cs] of untyped) {
      if (bound.has(tpName)) continue;
      const odd = cs.find(x => x.type !== cs[0].type && !(rank.includes(x.type) && rank.includes(cs[0].type)));
      if (odd) {
        throw this.error(`${c.name} の型引数 ${tpName} が決まりません（${typeString(cs[0].type)} と ${typeString(odd.type)} の、種類の違う定数を渡しています）`, odd.node,
          `in call to ${name}, mismatched types ${typeString(cs[0].type)} and ${typeString(odd.type)} (cannot infer ${tpName})`);
      }
      bound.set(tpName, defaultType(cs.reduce((a, x) => (rank.indexOf(x.type) > rank.indexOf(a) ? x.type : a), cs[0].type)));
    }
    const missing = tps.find(tp => !bound.has(tp.name));
    if (missing) {
      throw this.error(`${c.name} の型引数 ${missing.name} が、引数から決まりません（${c.name}[int](…) のように型引数を書きます）`, n,
        `in call to ${name}, cannot infer ${missing.name} (declared at ./main.go:${missing.loc.line}:${missing.loc.column})`);
    }
    const targs = tps.map(tp => bound.get(tp.name));
    tps.forEach((tp, i) => this.satisfy(targs[i], tp, c, n));
    const inst = this.instantiate(d, targs);
    c.ref = { kind: 'func', name: c.name, type: inst.sig.type, decl: inst };
    c.gtype = inst.sig.type;
    n.callKind = 'func';
    this.args(n, inst.sig.type, env, name, xs);
    return this.callResult(inst.sig.type);
  }

  /**
   * 型引数をすべて書いた総称関数の値 f := Max[int]（台帳 XR-055）：その型の写しを、ふつうの関数の値として使う。
   * 型引数の一部だけを書いて、残りを代入の先の型から決める形（Go 1.21）は、まだ扱わない
   */
  genericValue(n, e, env) {
    const d = e.decl, tps = d.tparams;
    const name = `${n.name}[${n.typeArgs.map(te => typeExprString(te)).join(', ')}]`;
    // 型引数は添字の式から読んだ 1 つだけ（2 つ以上はパーサーが「まだ」にする）
    if (n.typeArgs.length < tps.length) throw new GoUnsupportedError('型引数の一部だけを書いた総称関数の値', n.loc, 'generic function value with partial type arguments');
    const targs = n.typeArgs.map(te => this.resolveType(te, env));
    tps.forEach((tp, i) => this.satisfy(targs[i], tp, n, n.typeArgs[i]));
    const inst = this.instantiate(d, targs);
    n.ref = { kind: 'func', name, type: inst.sig.type, decl: inst };
    return { mode: 'value', type: inst.sig.type };
  }

  /** パッケージの総称関数の呼び出し slices.Sort(xs)・cmp.Compare(a, b)：引数から型引数を決め、決まった型の関数として検査する */
  pkgGenericCall(n, f, env) {
    const m = f.pkgGeneric, name = f.pkgName;
    const xs = n.arguments.map(a => { const x = this.expr(a, env); this.single(x, a); return x; });
    let ft;
    if (m.generic === 'T') {
      // 型のある引数の型。なければ定数の既定の型（int < rune < float64 の大きい方）
      const typed = xs.find(x => x.type && !isUntyped(x.type));
      let t = typed?.type;
      if (!t && xs.length) {
        const rank = [U.int, U.rune, U.float];
        const odd = xs.find(x => x.type !== xs[0].type && !(rank.includes(x.type) && rank.includes(xs[0].type)));
        if (odd) {
          throw this.error(`${name} の 2 つの引数は同じ型にします（${typeString(xs[0].type)} と ${typeString(odd.type)} は比べられません）`, odd.node,
            `in call to ${name}, mismatched types ${typeString(xs[0].type)} and ${typeString(odd.type)} (cannot infer T)`);
        }
        t = defaultType(xs.reduce((a, x) => (rank.indexOf(x.type) > rank.indexOf(a) ? x.type : a), xs[0].type));
      }
      if (t) this.satisfyPkg(t, m.constraint, n);
      ft = m.sig(t ?? ANY);
    } else if (m.generic === 'Seq' || m.generic === 'Seq2') {
      // 引数は func(yield func(V) bool)（Seq2 は func(yield func(K, V) bool)）。V（K, V）をそこから読む
      const want = m.generic === 'Seq' ? 1 : 2;
      const x0 = xs[0];
      if (!x0) throw this.error(`${name} の引数が足りません`, n, `not enough arguments in call to ${name}\n\thave ()\n\twant (iter.${m.generic}[${want === 1 ? 'V' : 'K, V'}])`);
      const u = x0.type && isFunc(x0.type) ? under(x0.type) : null;
      const y = u && u.params.length === 1 && !u.variadic && u.results.length === 0 ? under(u.params[0]) : null;
      const yp = y?.kind === 'func' ? y.params : null;
      if (!yp || yp.length !== want || y.results.length !== 1 || !identical(y.results[0], T.bool)) {
        const tp = want === 1 ? 'V' : 'K and V';
        throw this.error(`${name} には func(yield func(${want === 1 ? 'V' : 'K, V'}) bool) の形の関数を渡します（${exprString(x0.node)} は ${typeString(x0.type)}）`, x0.node,
          `in call to ${name}, type ${typeString(x0.type)} of ${exprString(x0.node)} does not match iter.${m.generic}[${want === 1 ? 'V' : 'K, V'}] (cannot infer ${tp})`);
      }
      if (m.constraint === 'ordered') this.satisfyPkg(yp[0], 'ordered', n);
      if (m.constraint === 'key') this.satisfyPkg(yp[0], 'comparable', n);
      ft = m.sig(x0.type, yp);
    } else if (m.generic === 'M') {
      // M は最初の（nil でない）map の引数の型、K・V はそのキー・値の型（maps.Keys など。P8-006）
      const mx = xs.find(x => x.mode !== 'nil' && x.type && isMap(x.type));
      if (!mx) {
        const x0 = xs[0];
        if (!x0) throw this.error(`${name} の引数が足りません`, n, `not enough arguments in call to ${name}`);
        // nil なら map の型が決まらない。map でない値なら、その型が ~map[K]V を満たさない（本物の文面）
        const [file, line, tp] = m.at.split(':');
        const col = `func ${name.split('.')[1]}[`.length + 1;
        throw this.error(`${name} の最初の引数には map を渡します（${x0.mode === 'nil' ? 'nil では型が決まりません' : `${exprString(x0.node)} は map ではありません`}）`, n,
          x0.mode === 'nil' ? `in call to ${name}, cannot infer ${tp} (declared at $GOROOT/src/maps/${file}:${line}:${col})`
            : `in call to ${name}, ${tp} (type ${typeString(x0.type)}) does not satisfy ~map[K]V`);
      }
      const u = under(mx.type);
      this.satisfyPkg(u.elem, m.constraint, n);
      ft = m.sig(mx.type, u.key, u.elem, (b, targs) => this.pkgTypeInst(`iter.${b}`, targs));
    } else {
      const st = this.inferSlice(n, m, name, xs);
      const e = under(st).elem;
      this.satisfyPkg(e, m.constraint, n);
      ft = m.sig(st, e, (b, targs) => this.pkgTypeInst(`iter.${b}`, targs));
    }
    n.callKind = 'pkg';
    n.pkgFunc = f.pkgFunc;
    n.callee.gtype = ft;
    this.args(n, ft, env, name, xs);
    return this.callResult(ft);
  }

  /**
   * slices の総称関数（S ~[]E）の S を、引数から決める（型引数の推論。本物と同じ順・同じ文面）。
   * m.want の役割ごとに、型の付いた引数から S・E を決め、最後に S の要素の型が E と同じかを確かめる
   */
  inferSlice(n, m, name, xs) {
    const args = n.arguments;
    const want = m.want ?? ['S'];
    const last = want[want.length - 1];
    const variadic = last.startsWith('...');
    const fixed = variadic ? want.length - 1 : want.length;
    if (m.want && !(n.spread && !variadic)) {
      const tooMany = (!variadic || n.spread) && xs.length > want.length;
      if (tooMany || xs.length < (n.spread ? want.length : fixed)) {
        throw this.error(`${name} の引数は ${variadic ? `${fixed} 個以上` : `${fixed} 個`}です（${xs.length} 個書いています）`, tooMany ? args[want.length] : n,
          `${tooMany ? 'too many' : 'not enough'} arguments in call to ${name}\n\thave (${this.haveTypes(xs)})\n\twant (${want.join(', ')})`);
      }
    }
    if (!m.want && !xs.length) throw this.error(`${name} の引数が足りません`, n, `not enough arguments in call to ${name}`);
    let S = null, E = null;
    const mismatch = (x, role, inferred) => {
      const t = typeString(x.type);
      return this.error(`${name} に渡した ${exprString(x.node)} の型（${t}）が、${inferred ? `ほかの引数から決まった型（${inferred}）` : `引数の形（${role}）`}と合いません`, x.node,
        `in call to ${name}, type ${t} of ${exprString(x.node)} does not match ${inferred ? `inferred type ${inferred} for ${role}` : role}`);
    };
    const bindS = (t, x) => {
      if (S === null || identical(S, t)) S = t;
      // 名前のある型とない型（Ages と []int）は、名前のある方に決まる
      else if (identical(under(S), under(t)) && (S.kind !== 'named' || t.kind !== 'named')) S = S.kind === 'named' ? S : t;
      else throw mismatch(x, 'S', typeString(S));
    };
    const bindE = (t, x, role = 'E') => {
      E ??= t;
      if (!identical(E, t)) throw mismatch(x, role, role.replace(/\bE\b/g, typeString(E)));
    };
    xs.forEach((x, i) => {
      const role = i < fixed ? want[i] : variadic ? last.slice(3) : null;
      if (!role || role === 'int' || x.mode === 'nil' || !x.type || isUntyped(x.type)) return;   // 型のない定数・nil からは決めない
      const u = under(x.type);
      if (i >= fixed && n.spread) {
        if (u.kind !== 'slice') throw mismatch(x, `[]${role}`, null);
        if (role === 'S') bindS(u.elem, x);
        else bindE(u.elem, x);
      } else if (role === 'S') bindS(x.type, x);
      else if (role === 'E') bindE(x.type, x);
      else {
        const params = role.split('E').length - 1;
        if (u.kind !== 'func' || u.variadic || u.params.length !== params) throw mismatch(x, role, null);
        u.params.forEach(p => bindE(p, x, role));
        const res = role.endsWith('bool') ? T.bool : T.int;
        if (u.results.length !== 1 || !identical(u.results[0], res)) throw mismatch(x, role, role.replace(/\bE\b/g, typeString(E)));
      }
    });
    const x0 = xs[0];
    if (S === null) {
      // nil だけなら S が、型のない定数なら（S は既定の型に決まり）E が決まらない
      const [file, line] = m.at.split(':');
      const col = `func ${name.split('.')[1]}[`.length + 1;
      const isNil = !x0 || x0.mode === 'nil';
      const [tp, at] = isNil ? ['S', col] : ['E', col + 8];
      const why = !x0 ? '引数がないと型が決まりません' : isNil ? 'nil では要素の型が決まりません' : `${exprString(x0.node)} はスライスではありません`;
      throw this.error(`${name} の最初の引数にはスライスを渡します（${why}）`, n,
        `in call to ${name}, cannot infer ${tp} (declared at $GOROOT/src/slices/${file}:${line}:${at})`);
    }
    const go = `in call to ${name}, S (type ${typeString(S)}) does not satisfy ~[]E`;
    if (!isSlice(S)) throw this.error(`${name} の最初の引数にはスライスを渡します（${exprString(x0.node)} はスライスではありません）`, n, go);
    if (E !== null && !identical(E, under(S).elem)) {
      throw this.error(`${name} に渡したスライスの要素の型（${typeString(under(S).elem)}）と、ほかの引数の型（${typeString(E)}）が合いません`, n, go);
    }
    return S;
  }

  satisfyPkg(t, constraint, n) {
    if (constraint === 'ordered') this.satisfy(t, { name: 'E', constraint: CMP_ORDERED }, null, n, true);
    else if (constraint === 'comparable') this.satisfy(t, { name: 'E', constraint: COMPARABLE }, null, n, true);
    else if (constraint === 'integer') this.satisfy(t, { name: 'Int', constraint: RAND_INTTYPE }, null, n, true);
  }

  /** 型引数 t が型パラメータ tp の制約を満たすか（型の和・comparable・メソッド。満たさなければ本物と同じ文面のエラー） */
  satisfy(t, tp, c, n, typeArg = false) {
    const k = tp.constraint;
    const u = under(k);
    const cs = typeString(k);
    const ts = typeString(t);
    if (u.terms) {
      const hit = u.terms.some(tm => (tm.tilde ? identical(under(t), under(tm.type)) : identical(t, tm.type)));
      if (!hit) {
        const near = u.terms.find(tm => !tm.tilde && identical(under(t), tm.type));
        const set = termsString(u.terms);
        const ja = cs === 'cmp.Ordered' ? '大小を比べられる型：整数・浮動小数点数・文字列' : cs === 'rand.intType' ? '整数の型' : `${set} のどれか`;
        throw this.error(`${ts} は ${cs} の条件（${ja}）を満たしません${near ? `（${ts} のように ${typeString(near.type)} に名前を付けた型も入れるには、~${typeString(near.type)} と書きます）` : ''}`, n,
          `${ts} does not satisfy ${cs} (${near ? `possibly missing ~ for ${typeString(near.type)} in ${set}` : `${ts} missing in ${set}`})`);
      }
    }
    if (u.comparable && !comparable(t)) {
      throw this.error(`${ts} は ${cs} の条件（== で比べられる型）を満たしません（スライス・map・関数は == で比べられません）`, n, `${ts} does not satisfy ${cs}`);
    }
    const miss = u.methods.length ? missingMethod(t, k) : null;
    if (miss) {
      throw this.error(`${ts} は ${cs} の条件を満たしません（${ts}${miss.wrongType ? missJa(miss) : ` はメソッド ${miss.name} を持っていません`}）`, n,
        typeArg ? `${ts} does not satisfy ${cs} (${missDetail(miss)}` : `in call to ${c.name}, ${tp.name} (type ${ts}) does not satisfy ${cs} (${missDetail(miss)}`);
    }
  }

  /** 総称関数の本体を、型パラメータのまま 1 回検査する（本物と同じく、使える演算子は制約で決まる。ADR-007 の 3）。
   *  型パラメータは、制約のインターフェースを中身に持つ名前の型にする。見つけるのは制約に関わる誤り（constraintError）だけで、
   *  ほかの誤りは、型引数ごとの写し（instantiate）の検査に任せる */
  genericBody(d) {
    const g = cloneNode(d.pristine);
    const tenv = new Env(this.pkg);
    for (const tp of d.tparams) {
      const t = named(tp.name, under(tp.constraint));
      t.typeParam = tp;
      tenv.names.set(tp.name, { kind: 'type', name: tp.name, type: t });
    }
    const prevErrors = this.errors;
    const prevFn = this.fnNode;
    const prevEnvs = this.funcEnvs;
    this.errors = [];
    this.funcEnvs = [];
    this.fnNode = null;
    try {
      // 引数の型の誤り（undefined: U）は、ここから投げて普通のエラーにする（呼ばれない総称関数でも本物は知らせる）
      this.funcBody(g, this.signature(g.params, g.results, tenv), tenv);
    } finally {
      const found = this.errors.filter(e => e.constraintError);
      this.errors = prevErrors;
      this.funcEnvs = prevEnvs;
      this.fnNode = prevFn;
      found.forEach(e => this.report(e));
    }
  }

  /** 型パラメータの値の 2 項演算（a + b・a < b・a == b）：制約の型の集まりのどの型でも使える演算子か */
  typeParamBinary(op, a, b, n, cmp) {
    const cerr = (ja, en) => Object.assign(this.error(ja, n, en), { constraintError: true });
    // 型の決まっていない定数は、型パラメータになりうるすべての型で表せるときだけ、その型パラメータの値になる（a * 2）
    for (const [x, o] of [[a, b], [b, a]]) {
      if (!isUntyped(x.type) || !o.type?.typeParam) continue;
      const terms = under(o.type).terms;
      const fits = (tm) => { try { this.convertUntypedOr({ ...x }, under(tm.type), () => new Error()); return true; } catch { return false; } };
      if (x.mode !== 'const' || !terms || !terms.every(fits)) {
        throw cerr(`${exprString(x.node)} は ${o.type.name} の値に変換できません（${o.type.name} になりうる型のどれかで表せません）`,
          `cannot convert ${exprString(x.node)} (${this.desc(x)}) to type ${o.type.name}`);
      }
      x.type = o.type;
    }
    if (!identical(a.type, b.type)) {
      throw cerr(`${op} の両側の型が違います（${typeString(a.type)} と ${typeString(b.type)}）`, `invalid operation: ${exprString(n)} (mismatched types ${typeString(a.type)} and ${typeString(b.type)})`);
    }
    const t = a.type;
    const u = under(t);
    const terms = u.terms ?? [];
    const all = (pred) => u.terms && terms.every(tm => pred(tm.type));
    if (op === '==' || op === '!=') {
      if (!u.comparable && !all(comparable)) {
        throw cerr(`${t.name} の値は == で比べられません（制約 ${typeString(t.typeParam.constraint)} には == で比べられない型も入ります。制約を comparable にします）`,
          `invalid operation: ${exprString(n)} (incomparable types in type set)`);
      }
      return { mode: 'value', type: U.bool };
    }
    if (cmp) {
      if (!all(x => isNumeric(x) || isString(x))) {
        throw cerr(`${t.name} の値は ${op} で大小を比べられません（制約 ${typeString(t.typeParam.constraint)} には、大小を比べられない型も入ります。cmp.Ordered などを制約にします）`,
          `invalid operation: ${exprString(n)} (type parameter ${t.name} cannot use operator ${op})`);
      }
      return { mode: 'value', type: U.bool };
    }
    const ok = op === '&&' || op === '||' ? all(isBoolean)
      : op === '+' ? all(x => isNumeric(x) || isString(x))
        : ['-', '*', '/'].includes(op) ? all(isNumeric) : all(isInteger);
    if (!ok) {
      throw cerr(`${op} は ${t.name} の値には使えません（制約 ${typeString(t.typeParam.constraint)} には、${op} を使えない型も入ります）`,
        `invalid operation: operator ${op} not defined on ${exprString(a.node)} (${this.desc(a)})`);
    }
    return { mode: 'value', type: t };
  }

  /** 総称型の宣言 type Stack[T any] …：制約だけを読む。型は型引数ごとに写す（instantiateType） */
  declareGenericType(d, env) {
    Object.defineProperty(d, 'instances', { value: [] });
    Object.defineProperty(d, 'methodDecls', { value: [] });
    this.inConstraint = true;
    try { d.tparams = d.typeParams.map(tp => ({ name: tp.name, loc: tp.loc, constraint: asConstraint(this.resolveType(tp.constraint, env)), te: tp.constraint })); } finally { this.inConstraint = false; }
    env.names.set(d.id.name, { kind: 'type', generic: true, name: d.id.name, decl: d, env });
  }

  /** 型引数を書かずに総称型を使った（var s Stack）：本物の文面は Stack[T any] と制約を並べる（[K, V any] はまとめて書く） */
  genericWithoutInst(e, te) {
    const tps = e.decl.typeParams;
    const parts = tps.map((tp, i) => (tps[i + 1]?.constraint === tp.constraint ? tp.name : `${tp.name} ${typeExprString(tp.constraint)}`));
    const full = `${e.name}[${parts.join(', ')}]`;
    return this.error(`総称型 ${full} は、型引数を書かないと使えません（${e.name}[int] のように書きます）`, te, `cannot use generic type ${full} without instantiation`);
  }

  /** パッケージの総称型の実体 iter.Seq[int]・iter.Seq2[int,string]（P8-005）：同じ型引数なら前の実体を使う。%T も本物と同じ iter.Seq[int] */
  pkgGenericType(te, env) {
    const [pkgName, member] = te.name.split('.');
    const imp = this.imports.get(pkgName);
    if (!imp) throw this.error(`パッケージ ${pkgName} が見つかりません（import していません）`, te, `undefined: ${pkgName}`);
    imp.used = true;
    const m = PACKAGES[imp.path][member];
    if (!m && STD_MEMBERS[imp.path]?.includes(member)) throw new GoUnsupportedError(`型 ${te.name}`, te.loc, `type ${te.name}`);
    if (!m) throw this.error(`${te.name} が見つかりません（${pkgName} パッケージにはありません）`, te, `undefined: ${te.name}`);
    const g = m.genericType;
    if (!g) throw m.generic ? new GoUnsupportedError('パッケージの総称関数', te.loc, 'generic functions of packages') : new GoUnsupportedError(`型 ${te.name}`, te.loc, `type ${te.name}`);
    if (te.args.length !== g.tparams.length) {
      const few = te.args.length < g.tparams.length;
      throw this.error(`${te.name} の型引数は ${g.tparams.length} 個です（${te.args.length} 個書いています）`, te,
        `${few ? 'not enough' : 'too many'} type arguments for type ${member}: have ${te.args.length}, want ${g.tparams.length}`);
    }
    const targs = te.args.map(a => this.resolveType(a, env));
    return this.pkgTypeInst(`${imp.path}.${member}`, targs);
  }

  /** パッケージの総称型 base（iter.Seq など、パッケージの道の名前）の実体。slices.All の結果の型 iter.Seq2[int,E] もここで作る（P8-006） */
  pkgTypeInst(base, targs) {
    const [path, member] = base.split('.');
    this.pkgInstances ??= [];
    const old = this.pkgInstances.find(t => t.generic.base === base && t.generic.targs.every((x, k) => identical(x, targs[k])));
    if (old) return old;
    const t = named(`${base}[${targs.map(x => typeString(x)).join(',')}]`, PACKAGES[path][member].genericType.make(targs));
    t.generic = { base, targs };
    this.pkgInstances.push(t);
    return t;
  }

  /** 総称型の実体（Stack[int]）：同じ型引数なら前の実体を使う。名前は本物と同じく Pair[string,int]。メソッドも写す */
  instantiateType(e, targs) {
    const d = e.decl;
    const old = d.instances.find(t => t.generic.targs.every((x, k) => identical(x, targs[k])));
    if (old) return old;
    const t = named(`${d.id.name}[${targs.map(x => typeString(x)).join(',')}]`);
    t.generic = { base: d.id.name, targs };
    d.instances.push(t);   // 中身を決める前に登録する（type Node[T any] struct{ next *Node[T] }）
    const tenv = new Env(e.env);
    d.tparams.forEach((tp, k) => tenv.names.set(tp.name, { kind: 'type', name: tp.name, type: targs[k] }));
    const u = this.resolveType(d.typeExpr, tenv);
    t.underlying = u.kind === 'named' ? under(u) : u;
    for (const md of d.methodDecls) this.instantiateMethod(t, md);
    return t;
  }

  /** 総称型のメソッド func (s *Stack[T]) Push(v T)：レシーバの型パラメータの名前を覚え、今ある実体に写す */
  declareGenericMethod(d, g, rt) {
    const gd = g.decl;
    const names = rt.args.map(a => a.name);
    if (gd.methodDecls.some(m => m.id.name === d.id.name)) {
      throw this.error(`メソッド ${gd.id.name}.${d.id.name} はすでに定義されています`, d.id, `method ${gd.id.name}.${d.id.name} already declared at ./main.go:${gd.methodDecls.find(m => m.id.name === d.id.name).id.loc.line}:${gd.methodDecls.find(m => m.id.name === d.id.name).id.loc.column}`);
    }
    Object.defineProperty(d, 'pristine', { value: cloneNode(d) });
    Object.defineProperty(d, 'instances', { value: [] });
    d.genericRecv = true;
    d.recvTParams = names;
    d.ptrRecv = d.recv.typeExpr.kind === 'pointer';
    d.qualifiedName = `${gd.id.name}.${d.id.name}`;
    gd.methodDecls.push(d);
    for (const t of [...gd.instances]) this.instantiateMethod(t, d);
  }

  /** 総称型の実体 t に、メソッド md の写しを付ける。本体は、型パラメータの残らない実体だけ後で検査する */
  instantiateMethod(t, md) {
    const name = md.id.name;
    if (isStruct(t) && under(t).fields.some(f => f.name === name)) {
      throw this.error(`${md.qualifiedName.split('.')[0]} には同じ名前のフィールド ${name} があります`, md.id, `field and method with the same name ${name}`);
    }
    const inst = cloneNode(md.pristine);
    const tenv = new Env(this.pkg);
    md.recvTParams.forEach((nm, k) => { if (nm !== '_') tenv.names.set(nm, { kind: 'type', name: nm, type: t.generic.targs[k] }); });
    inst.sig = this.signature(inst.params, inst.results, tenv);
    inst.recvType = md.ptrRecv ? pointerTo(t) : t;
    inst.ptrRecv = md.ptrRecv;
    inst.qualifiedName = md.qualifiedName;
    inst.displayName = md.ptrRecv ? `(*${t.name}).${name}` : `${t.name}.${name}`;
    md.instances.push(inst);
    t.methods.set(name, { name, type: inst.sig.type, ptrRecv: md.ptrRecv, decl: inst });
    if (!t.generic.targs.some(x => hasTypeParam(x))) this.pendingBodies.push(() => this.funcBody(inst, inst.sig, tenv));
  }

  /** 総称関数 d を型引数 targs で写す（同じ型引数なら前の写しを使う）。本体はその型で検査する。名前は Max[int] */
  instantiate(d, targs) {
    const old = d.instances.find(i => i.targs.every((t, k) => identical(t, targs[k])));
    if (old) return old;
    const inst = cloneNode(d.pristine);
    inst.targs = targs;
    inst.displayName = `${d.id.name}[${targs.map(t => typeString(t)).join(', ')}]`;
    inst.qualifiedName = d.qualifiedName;
    d.instances.push(inst);
    const tenv = new Env(this.pkg);
    d.tparams.forEach((tp, k) => tenv.names.set(tp.name, { kind: 'type', name: tp.name, type: targs[k] }));
    inst.sig = this.signature(inst.params, inst.results, tenv);
    const prevFn = this.fnNode;
    this.fnNode = null;
    try { this.funcBody(inst, inst.sig, tenv); } finally { this.fnNode = prevFn; }
    return inst;
  }

  /** 引数を検査する（数・型・可変長・f(g()) の形）。xs：先に検査した引数（総称関数の推論） */
  args(n, ft, env, name, pre = null) {
    const args = n.arguments;
    const ps = ft.params;
    const fixed = ft.variadic ? ps.length - 1 : ps.length;
    // f(g())：複数の値を返す呼び出しをそのまま渡す
    let xs = pre;
    if (!pre && args.length === 1 && args[0].type === 'CallExpression') {
      const x = this.expr(args[0], env);
      if (x.type?.kind === 'tuple') {
        const types = x.type.types;
        if (types.length < fixed || (!ft.variadic && types.length !== ps.length)) {
          throw this.error(`${name} の引数の数が合いません`, n, `${types.length < fixed ? 'not enough' : 'too many'} arguments in call to ${name}\n\thave ${typeString(x.type)}\n\twant (${ps.map(p => typeString(p)).join(', ')})`);
        }
        types.forEach((t, i) => this.assignTypes(t, i < fixed ? ps[i] : under(ps[ps.length - 1]).elem, args[0], `argument to ${name}`));
        n.tupleArg = true;
        return;
      }
      this.single(x, args[0]);
      xs = [x];
    }
    if (n.spread) {
      if (!ft.variadic) throw this.error(`${name} は可変長の引数の関数ではないので、... は使えません`, n, `have (...) but function is not variadic: ${name}`);
      if (args.length !== ps.length) throw this.error(`${name} の引数の数が合いません`, n, `${args.length < ps.length ? 'not enough' : 'too many'} arguments in call to ${name}`);
    }
    xs ??= args.map(a => { const x = this.expr(a, env); this.single(x, a); return x; });
    const tooFew = ft.variadic ? xs.length < fixed : xs.length < ps.length;
    const tooMany = !ft.variadic && xs.length > ps.length;
    if (tooFew || tooMany) {
      const want = ps.map((p, i) => (ft.variadic && i === ps.length - 1 ? `...${typeString(under(p).elem)}` : typeString(p))).join(', ');
      throw this.error(`${name} の引数は ${ft.variadic ? `${fixed} 個以上` : `${ps.length} 個`}です（${xs.length} 個書いています）`, tooMany ? args[ps.length] : n,
        `${tooFew ? 'not enough' : 'too many'} arguments in call to ${name}\n\thave (${this.haveTypes(xs)})\n\twant (${want})`);
    }
    xs.forEach((x, i) => {
      if (i < fixed) this.assign(x, ps[i], `argument to ${name}`);
      else if (n.spread) this.assign(x, ps[ps.length - 1], `argument to ${name}`);
      else this.assign(x, under(ps[ps.length - 1]).elem, `argument to ${name}`);
    });
  }

  conversion(n, t, env) {
    n.callKind = 'conversion';
    n.convType = t;
    if (n.arguments.length !== 1) {
      throw this.error(`型の変換 ${typeString(t)}(…) には、値を 1 つだけ書きます`, n, n.arguments.length ? `too many arguments in conversion to ${typeString(t)}` : `missing argument in conversion to ${typeString(t)}`);
    }
    const a = n.arguments[0];
    const x = this.expr(a, env);
    this.single(x, a);
    const bad = () => this.error(`${exprString(a)}（${typeString(x.type)}）は ${typeString(t)} に変換できません`, a, `cannot convert ${exprString(a)} (${this.desc(x)}) to type ${typeString(t)}`);
    if (x.mode === 'nil') {
      if (!isNillable(t)) throw bad();
      a.gtype = t; a.constValue = null;
      return { mode: 'value', type: t };
    }
    // 型の決まっていないシフト（uint16(1 << i)）：1 は変換先の型になる（float64(1 << i) は本物もエラー）
    if (x.mode !== 'const' && isUntyped(x.type) && isNumeric(x.type)) this.convertUntyped(x, isNumeric(t) ? t : defaultType(x.type), 'conversion');
    // 定数の変換は定数（float64(3)・string(rune(65)) は Phase 0 では定数にしない）
    if (x.mode === 'const' && (isNumeric(t) || isString(t) && isString(x.type) || isBoolean(t))) {
      if (isNumeric(t) && !isNumeric(x.type)) throw bad();
      if (isBoolean(t) && !isBoolean(x.type)) throw bad();
      const from = isUntyped(x.type) ? x.type : isInteger(x.type) ? U.int : isFloat(x.type) ? U.float : x.type;
      let v = x.val;
      if (isInteger(t) && isFloat(from) && !isUntyped(x.type)) {
        // 型の付いた小数の定数を整数に：小数部があればエラー（本物は truncated）
        if (!Number.isInteger(Number(v))) throw this.error(`${exprString(a)} は小数部があるので ${typeString(t)} に変換できません`, a, `cannot convert ${exprString(a)} (${this.desc(x)}) to type ${typeString(t)}`);
      }
      const r = representable(v, from, t);
      if (!r.ok) {
        throw this.error(r.why === 'truncated' ? `${exprString(a)} は小数部があるので ${typeString(t)} に変換できません` : `${exprString(a)} は ${typeString(t)} の範囲に入りません`, a,
          `cannot convert ${exprString(a)} (${this.desc(x)}) to type ${typeString(t)}`);
      }
      if (isUntyped(x.type)) { a.gtype = isInteger(t) && isFloat(x.type) ? T.float64 : defaultType(x.type); a.constValue = runtimeValue(x.val, a.gtype); }
      return { mode: 'const', type: t, val: r.val };
    }
    if (isUntyped(x.type)) {
      // string(65) など
      const dt = isString(t) && isInteger(x.type) ? T.rune : defaultType(x.type);
      this.convertUntyped(x, dt, 'conversion');
    }
    const from = x.type;
    const ok = this.assignableTo(from, t) || identical(under(from), under(t))
      || (isNumeric(from) && isNumeric(t))
      || (isString(t) && (isInteger(from) || (isSlice(from) && [T.byte, T.rune].includes(under(under(from).elem)))))
      || (isString(from) && isSlice(t) && [T.byte, T.rune].includes(under(under(t).elem)))
      || (isPointer(from) && isPointer(t) && identical(under(under(from).elem), under(under(t).elem)));
    if (!ok) throw bad();
    if (isIface(t) && !isIface(from)) a.box = true;
    if (isString(t) && isInteger(from)) n.convKind = 'rune';
    return { mode: 'value', type: t };
  }

  builtinCall(n, name, env, opts) {
    n.callKind = 'builtin';
    n.builtin = name;
    const args = n.arguments;
    const val = (i) => { const x = this.expr(args[i], env); this.single(x, args[i]); return x; };
    const need = (k, exact = true) => {
      if (exact ? args.length !== k : args.length < k) {
        throw this.error(`${name} の引数の数が合いません`, n, `invalid operation: ${args.length < k ? 'not enough' : 'too many'} arguments for ${exprString(n)} (expected ${k}, found ${args.length})`);
      }
    };
    switch (name) {
      case 'len': case 'cap': {
        need(1);
        const x = val(0);
        let t = x.type;
        if (isPointer(t) && isArray(under(t).elem)) t = under(t).elem;
        const u = under(t);
        const ok = name === 'len' ? (isString(t) || ['array', 'slice', 'map', 'chan'].includes(u?.kind)) : ['array', 'slice', 'chan'].includes(u?.kind);
        if (!ok) throw this.error(`${name} は ${typeString(x.type)} の値には使えません`, args[0], `invalid argument: ${exprString(args[0])} (${this.desc(x)}) for built-in ${name}`);
        if (x.mode === 'const' && isString(x.type)) return { mode: 'const', type: T.int, val: BigInt(x.val.length) };
        if (u?.kind === 'array' && !hasCall(args[0])) { n.constValue = u.len; return { mode: 'const', type: T.int, val: BigInt(u.len) }; }
        if (isUntyped(x.type)) this.convertUntyped(x, T.string, name);
        return { mode: 'value', type: T.int };
      }
      case 'append': {
        if (!args.length) throw this.error('append には、足す先のスライスを書きます', n, 'not enough arguments for append() (expected 1, found 0)');
        const s = val(0);
        if (s.mode === 'nil') throw this.error('append の最初には、型の分かるスライスを書きます', args[0], 'first argument to append must be a typed slice; have untyped nil');
        if (!isSlice(s.type)) throw this.error(`append の最初の引数はスライスにします（${typeString(s.type)} です）`, args[0], `invalid append: argument must be a slice; have ${exprString(args[0])} (${this.desc(s)})`);
        const elem = under(s.type).elem;
        if (n.spread) {
          if (args.length !== 2) throw this.error('... を付けるときは、append の引数は 2 つにします', n, `can only use ... with final argument in list`);
          const x = val(1);
          if (isString(x.type) && elem === T.byte) { if (isUntyped(x.type)) this.convertUntyped(x, T.string, 'append'); n.appendString = true; }
          else this.assign(x, sliceOf(elem), 'argument to append');
        } else {
          for (let i = 1; i < args.length; i++) this.assign(val(i), elem, 'argument to append');
        }
        if (opts.stmt) throw this.error('append の結果を使っていません（s = append(s, x) のように、結果を入れ直します）', n, `${exprString(n)} (value of type ${typeString(s.type)}) is not used`);
        return { mode: 'value', type: s.type };
      }
      case 'make': {
        if (!args.length) throw this.error('make には型を書きます', n, 'not enough arguments for make() (expected 1, found 0)');
        const t = this.typeArg(args[0], env);
        n.makeType = t;
        const u = under(t);
        if (!['slice', 'map', 'chan'].includes(u?.kind)) {
          if (u?.kind === 'array') throw this.error('配列は make で作りません（var a [3]int と書きます）', args[0], `invalid argument: cannot make ${exprString(args[0])}: type must be slice, map, or channel`);
          throw this.error(`make で作れるのはスライス・map・チャネルです`, args[0], `invalid argument: cannot make ${exprString(args[0])}: type must be slice, map, or channel`);
        }
        // チャネル（make(chan int)・make(chan int, 3)）の引数は、型とバッファの大きさの 2 つまで
        if (u.kind === 'chan' && args.length > 2) throw this.error('チャネルの make に書けるのは、型とバッファの大きさの 2 つまでです', n, `invalid operation: ${exprString(n)} expects 1 or 2 arguments; found ${args.length}`);
        if (u.kind === 'slice' && args.length < 2) throw this.error('スライスの make には長さを書きます（make([]int, 3)）', n, `invalid operation: ${exprString(n)} expects 2 or 3 arguments; found 1`);
        if (args.length > 3) throw this.error('make の引数が多すぎます', n, `invalid operation: ${exprString(n)} expects 2 or 3 arguments; found ${args.length}`);
        for (let i = 1; i < args.length; i++) {
          const x = val(i);
          if (!isInteger(x.type) && !(isUntyped(x.type) && x.mode === 'const' && Number.isInteger(Number(x.val)))) throw this.error('長さ・容量には整数を書きます', args[i], `cannot convert ${exprString(args[i])} (${this.desc(x)}) to type int`);
          if (isUntyped(x.type)) this.convertUntyped(x, T.int, 'make');
          if (x.mode === 'const' && Number(x.val) < 0) throw this.error('長さ・容量に負の数は書けません', args[i], `invalid argument: index ${exprString(args[i])} (constant of type int) must not be negative`);
        }
        if (args.length === 3 && args[1].constValue !== undefined && args[2].constValue !== undefined && Number(args[1].constValue) > Number(args[2].constValue)) {
          throw this.error('長さが容量より大きいです', n, `invalid argument: length and capacity swapped`);
        }
        return { mode: 'value', type: t };
      }
      case 'new': {
        need(1);
        const t = this.typeArg(args[0], env);
        n.newType = t;
        return { mode: 'value', type: pointerTo(t) };
      }
      case 'delete': {
        need(2);
        const m = val(0);
        if (!isMap(m.type)) throw this.error('delete の最初の引数は map にします', args[0], `invalid argument: ${exprString(args[0])} (${this.desc(m)}) is not a map`);
        this.assign(val(1), under(m.type).key, 'argument to delete');
        return { mode: 'novalue', type: null };
      }
      case 'copy': {
        need(2);
        const d = val(0), s = val(1);
        if (!isSlice(d.type)) throw this.error('copy の最初の引数はスライスにします', args[0], `invalid argument: copy expects slice arguments; found ${exprString(args[0])} (${this.desc(d)}) and ${exprString(args[1])} (${this.desc(s)})`);
        if (isString(s.type) && under(d.type).elem === T.byte) { if (isUntyped(s.type)) this.convertUntyped(s, T.string, 'copy'); }
        else if (!isSlice(s.type) || !identical(under(d.type).elem, under(s.type).elem)) {
          throw this.error('copy の 2 つの引数は、同じ要素の型のスライスにします', n, `invalid copy: arguments ${exprString(args[0])} (${this.desc(d)}) and ${exprString(args[1])} (${this.desc(s)}) have different element types ${typeString(under(d.type).elem)} and ${isSlice(s.type) ? typeString(under(s.type).elem) : typeString(s.type)}`);
        }
        return { mode: 'value', type: T.int };
      }
      case 'panic': {
        need(1);
        const x = val(0);
        this.assign(x, ANY, 'argument to panic');
        return { mode: 'novalue', type: null };
      }
      case 'recover': need(0); return { mode: 'value', type: ANY };
      case 'print': case 'println': {
        for (let i = 0; i < args.length; i++) { const x = val(i); if (isUntyped(x.type)) this.convertUntyped(x, defaultType(x.type), name); }
        return { mode: 'novalue', type: null };
      }
      case 'min': case 'max': {
        need(1, false);
        const xs = args.map((_, i) => val(i));
        let t = xs.find(x => !isUntyped(x.type))?.type ?? null;
        // 型の決まっていないシフト（min(1<<i, 5)）だけ：定数ではないので、既定の型にして比べる
        if (!t && xs.some(x => x.mode !== 'const')) t = defaultType(xs.some(x => x.type === U.float) ? U.float : xs.find(x => x.mode !== 'const').type);
        if (!t) {
          // すべて定数
          const allFloat = xs.some(x => x.type === U.float);
          const cmp = (a, b) => (typeof a.val === 'string' ? (a.val < b.val ? -1 : a.val > b.val ? 1 : 0) : Rat.from(a.val).cmp(Rat.from(b.val)));
          const pick = xs.reduce((best, x) => ((name === 'min' ? cmp(x, best) < 0 : cmp(x, best) > 0) ? x : best));
          return { mode: 'const', type: allFloat ? U.float : pick.type, val: pick.val };
        }
        if (!isNumeric(t) && !isString(t)) throw this.error(`${name} は数か文字列にだけ使えます`, n, `invalid argument: ${exprString(args[0])} cannot be ordered`);
        xs.forEach(x => { if (isUntyped(x.type)) this.convertUntyped(x, t, name); else if (!identical(x.type, t)) throw this.error(`${name} の引数の型がそろっていません`, x.node, `invalid argument: mismatched types ${typeString(t)} (previous argument) and ${typeString(x.type)} (type of ${exprString(x.node)})`); });
        return { mode: 'value', type: t };
      }
      case 'close': {
        need(1);
        const x = val(0);
        const u = under(x.type);
        if (u?.kind !== 'chan') throw this.error('close にはチャネルを渡します', args[0], `invalid operation: cannot close non-channel ${exprString(args[0])} (${this.desc(x)})`);
        if (u.dir === 'recv') throw this.error(`${exprString(args[0])} は受け取るだけのチャネル（${typeString(x.type)}）なので、閉じられません`, args[0], `invalid operation: cannot close receive-only channel ${exprString(args[0])} (${this.desc(x)})`);
        return { mode: 'novalue', type: null };
      }
      case 'clear': {
        need(1);
        const x = val(0);
        if (!isMap(x.type) && !isSlice(x.type)) throw this.error('clear は map とスライスにだけ使えます', args[0], `invalid argument: ${exprString(args[0])} (${this.desc(x)}) must be a map or slice`);
        return { mode: 'novalue', type: null };
      }
    }
    throw new GoUnsupportedError(`組み込みの関数 ${name}`, n.loc, `built-in ${name}`);
  }

  /** make・new の型の引数（int・[]int・Point） */
  typeArg(a, env) {
    if (a.type === 'TypeExpr') return this.resolveType(a, env);
    if (a.type === 'Identifier') {
      const e = env.lookup(a.name);
      if (e?.kind === 'type') { if (!e.type) this.resolveTypeDecl(e.decl, env); return e.type; }
    }
    if (a.type === 'UnaryExpression' && a.operator === '*') return pointerTo(this.typeArg(a.argument, env));
    // new(式)（値で初期化した箱。Go 1.26 から）。式の中の変数は使ったことにする（使っていない変数のエラーを先に出さない）
    this.guard(() => this.expr(a, env));
    throw new GoUnsupportedError('new(式)（値で初期化した new。Go 1.26 から）', a.loc, 'new(expression)');
  }
}

/** 英語の序数（1st・2nd・3rd・4th） */
/** 利用者が書いた関数（関数リテラル・宣言した関数・メソッドの値）か */
/** メソッドが足りない理由の英語（本物の types2 と同じ。型だけが違えば、続きの行に have・want を書く。閉じ括弧まで） */
function missDetail(miss) {
  if (miss?.wrongType) {
    const sig = (t) => `${miss.name}${typeString({ ...t, names: undefined }).slice(4)}`; // 本物は引数の名前を書かない
    return `wrong type for method ${miss.name})\n\t\thave ${sig(miss.wrongType)}\n\t\twant ${sig(miss.want)}`;
  }
  return (miss?.ptrRecv ? `method ${miss.name} has pointer receiver` : `missing method ${miss?.name}`) + ')';
}

/** メソッドが足りない理由の日本語（「〜には」に続ける。型だけが違うときは、持っている型と求められる型を書く） */
function missJa(miss) {
  if (miss.wrongType) return `のメソッド ${miss.name} の型が ${typeString(miss.wrongType)} で、求められる ${typeString(miss.want)} と違う`;
  return `にはメソッド ${miss.name} が${miss.ptrRecv ? 'ありません（ポインタのレシーバのメソッドです）' : 'ありません'}`;
}

function isUserFunc(n) {
  return n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || (n.type === 'Identifier' && n.ref?.kind === 'func') || !!n.methodValue;
}

function ordinal(n) {
  const suf = n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th';
  return `${n}${suf}`;
}

/** 式の中に呼び出しがあるか（len(配列) が定数になるかどうか） */
function hasCall(n) {
  if (!n || typeof n !== 'object') return false;
  if (n.type === 'CallExpression') return true;
  return ['object', 'property', 'argument', 'left', 'right'].some(k => hasCall(n[k]));
}

/** 比べた結果（型の決まっていない bool）の型を、式の木の中まで t にする */
function setUntypedBool(node, t) {
  node.gtype = t;
  if (node.type === 'LogicalExpression') { setUntypedBool(node.left, t); setUntypedBool(node.right, t); }
  if (node.type === 'UnaryExpression' && node.operator === '!') setUntypedBool(node.argument, t);
}

// ── 定数 ───────────────────────────────────────────────────────────────────────

/** 定数の 2 項演算（a・b は検査の中の形：整数は BigInt、小数は Rat。t は演算の型） */
function foldBinary(op, a, b, t) {
  const intLike = isInteger(t) || (isUntyped(t) && (t.cls === 'int'));
  if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
    let c;
    if (isRat(a) || isRat(b)) c = Rat.from(a).cmp(Rat.from(b));
    else if (typeof a === 'boolean') c = a === b ? 0 : 1;
    else c = a < b ? -1 : a > b ? 1 : 0;
    switch (op) {
      case '==': return c === 0;
      case '!=': return c !== 0;
      case '<': return c < 0;
      case '>': return c > 0;
      case '<=': return c <= 0;
      case '>=': return c >= 0;
    }
  }
  if (typeof a === 'string') return a + b;
  if (intLike) {
    const x = toBig(a), y = toBig(b);
    switch (op) {
      case '+': return x + y;
      case '-': return x - y;
      case '*': return x * y;
      case '/': return x / y;
      case '%': return x % y;
      case '&': return x & y;
      case '|': return x | y;
      case '^': return x ^ y;
      case '&^': return x & ~y;
    }
  }
  const x = Rat.from(a), y = Rat.from(b);
  switch (op) {
    case '+': return x.add(y);
    case '-': return x.sub(y);
    case '*': return x.mul(y);
    case '/': return x.div(y);
  }
  return x;
}

/** 整数の定数（BigInt か、整数の Rat）→ BigInt */
const toBig = (v) => (isRat(v) ? v.trunc() : typeof v === 'number' ? BigInt(Math.trunc(v)) : v);

/**
 * 定数の値 v（型 from）を型 t で表せるか
 * @returns {{ ok: boolean, val?, why?: 'overflows'|'truncated'|null }}
 */
function representable(v, from, t) {
  const u = under(t);
  if (u.kind === 'iface') return { ok: true, val: v };
  if (isInteger(t)) {
    if (typeof v !== 'bigint' && typeof v !== 'number' && !isRat(v)) return { ok: false, why: null };
    let b;
    if (isRat(v)) {
      if (!v.isInt()) return { ok: false, why: 'truncated' };
      b = v.trunc();
    } else if (typeof v === 'number') {
      if (!Number.isInteger(v)) return { ok: false, why: 'truncated' };
      b = BigInt(v);
    } else b = v;
    const [lo, hi] = intRange(t);
    if (b < lo || b > hi) return { ok: false, why: 'overflows' };
    return { ok: true, val: b };
  }
  if (isFloat(t)) {
    if (typeof v !== 'bigint' && typeof v !== 'number' && !isRat(v)) return { ok: false, why: null };
    // 型の付いた小数の定数は、その型の精度に丸めた値（の正確な値）を持つ
    const x = u.bits === 32 ? Math.fround(Number(v)) : Number(v);
    if (!Number.isFinite(x)) return { ok: false, why: 'overflows' };
    return { ok: true, val: Rat.fromNumber(x) };
  }
  if (isString(t)) return typeof v === 'string' ? { ok: true, val: v } : { ok: false, why: null };
  if (isBoolean(t)) return typeof v === 'boolean' ? { ok: true, val: v } : { ok: false, why: null };
  return { ok: false, why: null };
}

/** 検査の中の定数の値 → 評価器の値（values.js の形） */
function runtimeValue(v, t) {
  if (isInteger(t)) return norm(toBig(v));
  // 定数は正確な値なので、負のゼロはない（-0.0 は 0）
  if (isFloat(t)) return (under(t).bits === 32 ? Math.fround(Number(v)) : Number(v)) + 0;
  if (isIface(t)) return v;
  return v;
}

/**
 * AST を検査して型を付ける
 * @throws {GoCompileError|GoUnsupportedError}
 */
/** 構文木の写し（総称関数の本体を型引数ごとに写す）。同じノードを 2 か所から指すとき（values と declarations）は、写しでも同じノード */
/** 型に型パラメータが残っているか（総称関数の本体を型パラメータのまま検査するときの Pair[K, V]） */
/** 使えるパッケージの型の、本物にはあるがまだ扱わないメソッド（bufio.Reader の Peek など）：「ない」でなく「まだ対応していません」（ADR-012 の追記） */
function stdMethodUnsupported(t, name, at) {
  const base = isPointer(t) ? under(t).elem : t;
  const key = base && (base.stdKey ?? typeString(base));   // math/rand の型は、パッケージのパスで引く（rand.Rand が v1・v2 の 2 つある）
  if (STD_METHODS[key]?.includes(name)) throw new GoUnsupportedError(`${key} のメソッド ${name}`, at.loc, `method ${key}.${name}`);
}

/** 添字の式として読んだ型（Max[int] の int・Max[*Point] の *Point・Max[pkg.T]）を、型の式にする。型と読めなければ null */
function exprAsType(e) {
  const te = (kind, extra) => ({ type: 'TypeExpr', kind, loc: e.loc, end: e.end, range: e.range, ...extra });
  if (e.type === 'TypeExpr') return e;
  if (e.type === 'Identifier' && !e.typeArgs) return te('name', { name: e.name });
  if (e.type === 'MemberExpression' && !e.computed && e.object.type === 'Identifier') return te('qualified', { name: `${e.object.name}.${e.property.name}` });
  if (e.type === 'UnaryExpression' && e.operator === '*') {
    const elem = exprAsType(e.argument);
    return elem && te('pointer', { elem });
  }
  return null;
}

function hasTypeParam(t, seen = new Set()) {
  if (!t || typeof t !== 'object' || seen.has(t)) return false;
  seen.add(t);
  if (t.typeParam) return true;
  if (t.generic) return t.generic.targs.some(x => hasTypeParam(x, seen));
  if (t.kind === 'named') return false;
  return [t.elem, t.key, ...(t.fields ?? []).map(f => f.type), ...(t.params ?? []), ...(t.results ?? []), ...(t.types ?? [])].some(x => hasTypeParam(x, seen));
}

function cloneNode(n, memo = new Map()) {
  if (!n || typeof n !== 'object' || (Object.getPrototypeOf(n) !== Object.prototype && !Array.isArray(n))) return n;
  if (memo.has(n)) return memo.get(n);
  const out = Array.isArray(n) ? [] : {};
  memo.set(n, out);
  for (const k of Object.keys(n)) out[k] = cloneNode(n[k], memo);
  return out;
}

/** 中身（underlying）がまだ決まっていない型を含むか（配列の要素・構造体のフィールドをたどる。comparable が見る範囲と同じ） */
function unresolvedType(t, seen = new Set()) {
  if (!t || seen.has(t)) return false;
  seen.add(t);
  if (t.kind === 'named') return !t.underlying || unresolvedType(t.underlying, seen);
  if (t.kind === 'array') return unresolvedType(t.elem, seen);
  if (t.kind === 'struct') return t.fields.some(f => unresolvedType(f.type, seen));
  return false;
}

export function check(ast) {
  new Checker(ast).run();
  // main の中の、エスケープしないスライスの元の配列をスタックに置く印（ADR-011）
  markStackSlices(ast);
  return ast;
}

export { representable, runtimeValue, encodeString };
