/**
 * parse.js — Go のソース → ESTree 名の AST（ADR-001）
 *
 * - 文・宣言・式の形は `@lezer/go`（1.0.1）の木から作る
 - **式の骨組み（演算子の優先順位）は読み直す**：`@lezer/go` は後置（`(…)`・`[i]`・`.x`）を、二項演算子・前置の演算子より
 *   弱く結び付ける（`x + f(y)` を `(x + f)(y)`、`x > s[i]` を `(x > s)[i]`、`*p.x` を `(*p).x`、`&a[0]` を `(&a)[0]` と読む。
 *   docs/phase0-report.md 4 節）。式の木を「被演算子・前置の演算子・後置・二項演算子」の並びに平らにして、Go の優先順位で
 *   組み直す（flattenExpr・ExprBuilder）。被演算子の中（関数リテラル・複合リテラル・型・引数の並び）は木をそのまま使う
 * - 構文エラー：木の最初の誤りの位置から、字句（lexer.js）を見て、本物の go と同じ文面で説明する（よくある形だけ。ほかは
 *   `unexpected 字句`）
 *
 * 位置は JSInterpreter に合わせる：loc = {line（1 始まり）, column（1 始まり）}、end = {line, column（1 始まりの最後の文字）}。
 * end は式にだけ付け、文には付けない（JavaVisualizer の ADR-003）。
 *
 * AST に足した Go のノード（ADR-001 の表）：SliceExpression・CompositeLiteral・TypeAssertion・DeferStatement・
 * TypeDeclaration・ConstDeclaration・FallthroughStatement・LabeledStatement、型を書いた所の TypeExpr。
 * 型 switch は SwitchStatement に typeSwitch を付けたもの。`for … range` は ForOfStatement、`a, b = b, a` は AssignmentExpression（left・right の代わりに targets・values）
 */
import { parser as goParser } from '@lezer/go';
import { GoSyntaxError, GoUnsupportedError } from './errors.js';
import { tokenize, describeToken, parseIntLiteral, parseFloatLiteral, unquote, runeValue } from './lexer.js';

/** ソースの位置 → 行・桁 */
function positionMapper(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1);
  const lineOf = (off) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= off) lo = mid; else hi = mid - 1;
    }
    return lo;
  };
  return {
    loc(off) { const l = lineOf(off); return { line: l + 1, column: off - starts[l] + 1 }; },
    end(off) { const l = lineOf(Math.max(0, off - 1)); return { line: l + 1, column: off - starts[l] }; },
  };
}

/** 文の種類（end を付けない） */
const STATEMENT_TYPES = new Set([
  'VariableDeclaration', 'ConstDeclaration', 'TypeDeclaration', 'ExpressionStatement', 'BlockStatement', 'IfStatement',
  'ForStatement', 'ForOfStatement', 'SwitchStatement', 'BreakStatement', 'ContinueStatement', 'ReturnStatement',
  'EmptyStatement', 'FunctionDeclaration', 'SwitchCase', 'SelectStatement', 'SelectCase', 'DeferStatement', 'GoStatement', 'FallthroughStatement', 'LabeledStatement',
]);

/** 平らにして組み直す式（演算子と後置） */
const OPERATOR_NODES = new Set(['BinaryExp', 'UnaryExp', 'SelectorExpr', 'IndexExpr', 'SliceExpr', 'CallExpr', 'TypeAssertion']);

/** Go の二項演算子の優先順位（仕様の Operator precedence） */
const BIN_PREC = {
  '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 3, '<=': 3, '>': 3, '>=': 3,
  '+': 4, '-': 4, '|': 4, '^': 4, '*': 5, '/': 5, '%': 5, '<<': 5, '>>': 5, '&': 5, '&^': 5,
};

class Converter {
  /**
   * @param {string} src 読む文字列（patchSemicolons で ; を足したもの）
   * @param {number[]} inserted 足した文字の位置（範囲を元のソースの位置に戻すため）
   * @param {Set<number>} bare 変数のない for range の前に足した `_` の位置
   * @param {string} source 元のソース（行・桁を数える）
   */
  constructor(src, inserted = [], bare = new Set(), source = src) {
    this.src = src;
    this.inserted = inserted;
    this.bare = bare;
    this.textRange = new WeakMap();
    // 行・桁は元のソースで数える（for range の前に足した `_ = ` の分、同じ行の後ろの桁がずれないように）
    const base = positionMapper(source);
    this.pm = { loc: (p) => base.loc(this.orig(p)), end: (p) => base.end(this.orig(p)) };
  }

  /** 読んだ文字列の位置 → 元のソースの位置 */
  orig(p) {
    let k = 0;
    while (k < this.inserted.length && this.inserted[k] < p) k++;
    return p - k;
  }

  node(type, from, to, props = {}) {
    const n = { type, ...props, loc: this.pm.loc(from), end: STATEMENT_TYPES.has(type) ? null : this.pm.end(to), range: [this.orig(from), this.orig(to)] };
    this.textRange.set(n, [from, to]);
    return n;
  }

  /** ノードの、読んだ文字列での位置（range は元のソースの位置なので、式を組み直すときはこちらを使う） */
  tfrom(e) { return this.textRange.get(e)[0]; }
  tto(e) { return this.textRange.get(e)[1]; }

  text(n) { return this.src.slice(n.from, n.to); }

  unsupported(what, n, whatEn) {
    return new GoUnsupportedError(what, this.pm.loc(n.from), whatEn);
  }

  /** 子のノード（記号・キーワードを除く） */
  kids(n) {
    const out = [];
    for (let c = n.firstChild; c; c = c.nextSibling) if (/^[A-Z]/.test(c.name)) out.push(c);
    return out;
  }

  /** 子のノード（記号・キーワードも含む） */
  all(n) {
    const out = [];
    for (let c = n.firstChild; c; c = c.nextSibling) out.push(c);
    return out;
  }

  // ── ファイル ──

  sourceFile(top) {
    const body = [];
    const imports = [];
    for (const c of this.kids(top)) {
      switch (c.name) {
        case 'PackageClause': {
          const name = this.kids(c).find(k => k.name === 'DefName');
          if (name && this.text(name) !== 'main') {
            throw new GoSyntaxError('パッケージの名前は main にします（package main）', this.pm.loc(name.from), `package ${this.text(name)} is not main (only package main is supported)`);
          }
          break;
        }
        case 'ImportDecl':
          for (const spec of this.specs(c, 'ImportSpec')) {
            const kids = this.kids(spec);
            const str = kids.find(k => k.name === 'String');
            const alias = kids.find(k => k.name === 'DefName');
            // 別名（import str "strings"）。_ は名前を付けない（使わなくてよい）。. （名前を付けずに取り込む）は扱わない
            if (this.all(spec).some(k => k.name === '.')) throw this.unsupported('import の . （名前を付けずに取り込む）', spec, 'dot imports');
            const path = unquote(this.text(str)).bytes;
            imports.push(this.node('ImportSpec', spec.from, spec.to, alias ? { path, alias: this.text(alias) } : { path }));
          }
          break;
        case 'FunctionDecl': body.push(this.funcDecl(c)); break;
        case 'MethodDecl': body.push(this.funcDecl(c, true)); break;
        case 'VarDecl':
          if (this.all(c).some(k => k.name === ':=')) {
            throw new GoSyntaxError('関数の外には、宣言（func・var・const・type・import）だけを書きます（関数の外では := は使えません。var x = 1 と書きます）',
              this.pm.loc(c.from), 'non-declaration statement outside function body');
          }
          body.push(...this.varDecl(c));
          break;
        case 'ConstDecl': body.push(this.constDecl(c)); break;
        case 'TypeDecl': body.push(...this.typeDecl(c)); break;
        case 'LineComment': case 'BlockComment': break;
        default:
          throw new GoSyntaxError('関数の外には、宣言（func・var・const・type・import）だけを書きます',
            this.pm.loc(c.from), 'non-declaration statement outside function body');
      }
    }
    return { type: 'Program', body, imports, loc: { line: 1, column: 1 }, end: null, range: [0, this.orig(this.src.length)], source: this.src };
  }

  /** ImportDecl・VarDecl などの中の Spec（かっこでまとめた SpecList の中も） */
  specs(n, name) {
    const out = [];
    for (const k of this.kids(n)) {
      if (k.name === name) out.push(k);
      else if (k.name === 'SpecList') out.push(...this.kids(k).filter(x => x.name === name));
    }
    return out;
  }

  // ── 宣言 ──

  funcDecl(n, method = false) {
    const kids = this.kids(n);
    let i = 0;
    let recv = null;
    if (method) {
      const ps = this.params(kids[i++]);
      if (ps.length !== 1) throw this.unsupported('レシーバが 1 つでないメソッド', n, 'methods without exactly one receiver');
      recv = ps[0];
    }
    const nameNode = kids[i++];
    const typeParams = kids[i]?.name === 'TypeParams' ? this.typeParams(kids[i++]) : null;
    const params = this.params(kids[i++]);
    let results = [];
    if (kids[i] && kids[i].name !== 'Block') results = this.results(kids[i++]);
    const block = kids[i];
    if (!block) {
      const brace = this.src.indexOf('{', n.to);
      if (brace >= 0 && /^\s*$/.test(this.src.slice(n.to, brace))) {
        throw new GoSyntaxError('関数の { は、func の行の終わりに書きます（Go では、行の終わりに ; が自動で入ります）', this.pm.loc(brace), 'unexpected semicolon or newline before {');
      }
      throw this.unsupported('本体のない関数の宣言', n, 'function declarations without a body');
    }
    const body = this.block(block);
    body.functionBody = true;
    return this.node('FunctionDeclaration', n.from, n.to, {
      id: this.ident(nameNode), typeParams, params, results, body, recv, bodyEnd: this.pm.loc(block.to - 1),
      variadic: params.some(p => p.variadic),
    });
  }

  /** 型パラメータの並び [A, B any, K cmp.Ordered] → [{ name, constraint（TypeExpr）, loc }] */
  typeParams(n) {
    const out = [];
    for (const p of this.kids(n).filter(k => k.name === 'TypeParam')) {
      const kids = this.kids(p);
      const constraint = this.type(kids.at(-1));
      for (const nm of kids.slice(0, -1)) out.push({ name: this.text(nm), constraint, loc: this.pm.loc(nm.from) });
    }
    return out;
  }

  /** 引数の並び → [Identifier（typeExpr 付き）]。名前のない引数は name: '_' */
  params(n) {
    const out = [];
    for (const p of this.kids(n).filter(k => k.name === 'Parameter')) {
      const kids = this.kids(p);
      const names = kids.filter(k => k.name === 'DefName');
      const typeNode = kids.find(k => k.name !== 'DefName');
      const variadic = this.all(p).some(k => k.name === '...');
      const typeExpr = this.type(typeNode);
      if (names.length === 0) out.push(this.node('Identifier', p.from, p.to, { name: '_', typeExpr, variadic, unnamed: true }));
      for (const nm of names) out.push({ ...this.ident(nm), typeExpr, variadic });
    }
    return out;
  }

  /** 戻り値の型（1 つの型か、かっこの並び）→ [{ name|null, typeExpr }] */
  results(n) {
    if (n.name !== 'Parameters') return [{ name: null, typeExpr: this.type(n), loc: this.pm.loc(n.from) }];
    return this.params(n).map(p => ({ name: p.unnamed ? null : p.name, typeExpr: p.typeExpr, loc: p.loc }));
  }

  varDecl(n) {
    const all = this.all(n);
    if (all.some(k => k.name === ':=')) {
      // x, y := 1, 2
      const names = this.kids(n).filter(k => k.name === 'DefName').map(k => this.ident(k));
      const opIdx = all.findIndex(k => k.name === ':=');
      const values = all.slice(opIdx + 1).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
      return [this.varNode(n, ':=', names, null, values)];
    }
    return this.specs(n, 'VarSpec').map(spec => {
      const kids = this.kids(spec);
      const names = kids.filter(k => k.name === 'DefName').map(k => this.ident(k));
      const eq = this.all(spec).findIndex(k => k.name === '=');
      const before = eq < 0 ? kids.slice(names.length) : this.all(spec).slice(0, eq).filter(k => /^[A-Z]/.test(k.name)).slice(names.length);
      const typeExpr = before.length ? this.type(before[0]) : null;
      const values = eq < 0 ? [] : this.all(spec).slice(eq + 1).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
      return this.varNode(spec, 'var', names, typeExpr, values, n);
    });
  }

  /** VariableDeclaration：declarations は名前ごと（値の数が名前と同じなら init 付き）。1 つの呼び出しで複数の名前なら tupleInit */
  varNode(n, kind, names, typeExpr, values, outer = n) {
    const declarations = names.map((id, i) => ({
      type: 'VariableDeclarator', id, init: values.length === names.length ? values[i] : null, loc: id.loc, end: id.end, range: id.range,
    }));
    const from = outer === n ? n.from : n.from;
    return this.node('VariableDeclaration', from, n.to, {
      kind, declarations, typeExpr, values,
      tupleInit: values.length === 1 && names.length > 1 ? values[0] : null,
    });
  }

  /** const（iota・値を省いた行は前の行の式をくり返す） */
  constDecl(n) {
    const specs = [];
    let prev = null;
    this.specs(n, 'ConstSpec').forEach((spec, iota) => {
      const kids = this.kids(spec);
      const names = kids.filter(k => k.name === 'DefName').map(k => this.ident(k));
      const eq = this.all(spec).findIndex(k => k.name === '=');
      let typeExpr = null, values;
      if (eq < 0) {
        if (!prev) throw new GoSyntaxError('const の最初の行には値を書きます', this.pm.loc(spec.from), 'missing init expr for const declaration');
        ({ typeExpr, values } = prev);
        values = values.map(v => this.expr(v.__lz));
      } else {
        const before = this.all(spec).slice(0, eq).filter(k => /^[A-Z]/.test(k.name)).slice(names.length);
        typeExpr = before.length ? this.type(before[0]) : null;
        values = this.all(spec).slice(eq + 1).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
        prev = { typeExpr, values };
      }
      specs.push({ names, typeExpr, values, iota, loc: this.pm.loc(spec.from) });
    });
    return this.node('ConstDeclaration', n.from, n.to, { specs });
  }

  typeDecl(n) {
    return this.specs(n, 'TypeSpec').map(spec => {
      const kids = this.kids(spec);
      // 総称型 type Stack[T any] struct{…}（ADR-007）
      const typeParams = kids[1]?.name === 'TypeParams' ? this.typeParams(kids[1]) : null;
      const alias = this.all(spec).some(k => k.name === '=');
      return this.node('TypeDeclaration', spec.from, spec.to, { id: this.ident(kids[0]), typeParams, typeExpr: this.type(kids[typeParams ? 2 : 1]), alias });
    });
  }

  ident(n) {
    return this.node('Identifier', n.from, n.to, { name: this.text(n) });
  }

  // ── 型 ──

  type(n) {
    if (!n) return null;
    const k = (i) => this.kids(n)[i];
    switch (n.name) {
      case 'TypeName': case 'VariableName':
        return this.node('TypeExpr', n.from, n.to, { kind: 'name', name: this.text(n) });
      case 'QualifiedType':
        return this.node('TypeExpr', n.from, n.to, { kind: 'qualified', name: this.text(n) });
      case 'PointerType': return this.node('TypeExpr', n.from, n.to, { kind: 'pointer', elem: this.type(k(0)) });
      case 'SliceType':
        // [...]T（要素の数で長さが決まる配列）も、`@lezer/go` は SliceType と読む
        if (this.all(n).some(c => c.name === '...')) return this.node('TypeExpr', n.from, n.to, { kind: 'array', len: null, elem: this.type(k(0)) });
        return this.node('TypeExpr', n.from, n.to, { kind: 'slice', elem: this.type(k(0)) });
      case 'ArrayType': {
        const kids = this.kids(n);
        if (kids.length === 1) return this.node('TypeExpr', n.from, n.to, { kind: 'array', len: null, elem: this.type(kids[0]) });   // [...]T
        return this.node('TypeExpr', n.from, n.to, { kind: 'array', len: this.expr(kids[0]), elem: this.type(kids[1]) });
      }
      case 'MapType': return this.node('TypeExpr', n.from, n.to, { kind: 'map', key: this.type(k(0)), elem: this.type(k(1)) });
      case 'ParenthesizedType': return this.type(k(0));
      // 制約の型の和（int | float64・~int。ADR-007）：terms は { tilde, type }
      case 'UnderlyingType': case 'TypeElem': {
        const one = (t) => (t.name === 'UnderlyingType'
          ? { tilde: true, type: this.type(this.kids(t).find(x => x.name !== '~')) }
          : { tilde: false, type: this.type(t) });
        const terms = n.name === 'UnderlyingType' ? [one(n)] : this.kids(n).filter(x => x.name !== 'LogicOp').map(one);
        return this.node('TypeExpr', n.from, n.to, { kind: 'union', terms });
      }
      case 'StructType': {
        const body = this.kids(n).find(x => x.name === 'StructBody');
        const fields = [];
        for (const fd of this.kids(body).filter(x => x.name === 'FieldDecl')) {
          const kids = this.kids(fd);
          const names = kids.filter(x => x.name === 'FieldName');
          const typeNode = kids.find(x => x.name !== 'FieldName' && x.name !== 'String');
          if (names.length === 0) {
            // 埋め込んだフィールド（型の名前がフィールドの名前。sort.Interface ならパッケージ名を除いた Interface）
            // *T の * は、`@lezer/go` では FieldDecl の直下の記号になる（PointerType にならない）
            const base = this.type(typeNode);
            const te = this.all(fd).some(c => c.name === '*') ? this.node('TypeExpr', fd.from, fd.to, { kind: 'pointer', elem: base }) : base;
            fields.push({ name: base.name.slice(base.name.lastIndexOf('.') + 1), typeExpr: te, embedded: true, loc: this.pm.loc(fd.from) });
          } else {
            const te = this.type(typeNode);
            for (const nm of names) fields.push({ name: this.text(nm), typeExpr: te, loc: this.pm.loc(nm.from) });
          }
        }
        return this.node('TypeExpr', n.from, n.to, { kind: 'struct', fields });
      }
      case 'FunctionType': {
        const kids = this.kids(n);
        const params = this.params(kids[0]);
        const results = kids[1] ? this.results(kids[1]) : [];
        return this.node('TypeExpr', n.from, n.to, { kind: 'func', params, results });
      }
      case 'InterfaceType': {
        const body = this.kids(n).find(x => x.name === 'InterfaceBody');
        const methods = [];
        const embeds = [];   // 埋め込んだインターフェース（Stringer・fmt.Stringer・error）
        for (const m of this.kids(body)) {
          if (m.name === 'TypeName' || m.name === 'QualifiedType' || m.name === 'TypeElem' || m.name === 'UnderlyingType') {
            embeds.push(this.type(m));
            continue;
          }
          if (m.name !== 'MethodElem') throw this.unsupported('インターフェースの型の制約', m, 'type constraints');
          const kids = this.kids(m);
          const params = this.params(kids[1]);
          const results = kids[2] ? this.results(kids[2]) : [];
          methods.push({ name: this.text(kids[0]), params, results, loc: this.pm.loc(m.from) });
        }
        return this.node('TypeExpr', n.from, n.to, { kind: 'iface', methods, embeds });
      }
      case 'ChannelType': {
        // chan T・chan<- T・<-chan T（P7-001）
        const all = this.all(n);
        const elemNode = all.find(x => x.name !== 'chan' && x.name !== '<-');
        const dir = all[0].name === '<-' ? 'recv' : all[1]?.name === '<-' ? 'send' : 'both';
        // chan<- chan int は、@lezer/go では chan と「<- chan int」に分かれる。本物と同じく chan<- (chan int) に読み直す
        if (dir === 'both' && elemNode?.name === 'ChannelType' && this.all(elemNode)[0].name === '<-') {
          const inner = this.all(elemNode);
          const innerElem = inner.find(x => x.name !== 'chan' && x.name !== '<-');
          const innerDir = inner[2]?.name === '<-' ? 'send' : 'both';
          const elem = this.node('TypeExpr', inner[1].from, elemNode.to, { kind: 'chan', dir: innerDir, elem: this.type(innerElem) });
          return this.node('TypeExpr', n.from, n.to, { kind: 'chan', dir: 'send', elem });
        }
        return this.node('TypeExpr', n.from, n.to, { kind: 'chan', dir, elem: this.type(elemNode) });
      }
      case 'ParameterizedType': {
        // 総称型の実体 Stack[int]・Pair[string, int]（ADR-007）
        // パッケージの総称型 iter.Seq[int]・iter.Seq2[int, string]（P8-005）は qualified の印を付ける
        const qualified = k(0).name === 'QualifiedType';
        if (k(0).name !== 'TypeName' && !qualified) throw this.unsupported('総称型の書き方', n, 'generic type syntax');
        return this.node('TypeExpr', n.from, n.to, { kind: 'inst', name: this.text(k(0)), qualified, args: this.kids(k(1)).map(t => this.type(t)) });
      }
    }
    throw this.unsupported(`型の書き方（${n.name}）`, n, `type syntax (${n.name})`);
  }

  // ── 文 ──

  block(n) {
    const body = [];
    for (const c of this.kids(n)) body.push(...this.stmt(c));
    return this.node('BlockStatement', n.from, n.to, { body, closeLoc: this.pm.loc(n.to - 1) });
  }

  /** 文 → AST の文の列（var ( … ) は複数になる） */
  stmt(n) {
    switch (n.name) {
      case 'Block': return [this.block(n)];
      case 'LineComment': case 'BlockComment': return [];
      case 'VarDecl': return this.varDecl(n);
      case 'ConstDecl': return [this.constDecl(n)];
      case 'TypeDecl': return this.typeDecl(n);
      case 'ExprStatement': return [this.node('ExpressionStatement', n.from, n.to, { expression: this.expr(this.kids(n)[0]) })];
      case 'Assignment': case 'IncDecStatement': {
        const e = this.simpleStmtExpr(n);
        return [this.node('ExpressionStatement', n.from, n.to, { expression: e })];
      }
      case 'IfStatement': return [this.ifStmt(n)];
      case 'ForStatement': return [this.forStmt(n)];
      case 'SwitchStatement': return [this.switchStmt(n)];
      case 'ReturnStatement':
        return [this.node('ReturnStatement', n.from, n.to, { arguments: this.kids(n).map(k => this.expr(k)) })];
      case 'GotoStatement': {
        const kw = this.all(n)[0].name;
        const label = this.kids(n).find(k => k.name === 'LabelName');
        if (kw === 'break') return [this.node('BreakStatement', n.from, n.to, { label: label ? this.text(label) : null })];
        if (kw === 'continue') return [this.node('ContinueStatement', n.from, n.to, { label: label ? this.text(label) : null })];
        throw this.unsupported('goto', n, 'goto');
      }
      case 'FallthroughStatement': return [this.node('FallthroughStatement', n.from, n.to)];
      case 'DeferStatement': {
        const call = this.expr(this.kids(n)[0]);
        if (call.type !== 'CallExpression') {
          throw new GoSyntaxError('defer の後には関数の呼び出しを書きます', this.pm.loc(n.from), 'expression in defer must be function call');
        }
        return [this.node('DeferStatement', n.from, n.to, { call })];
      }
      case 'LabeledStatement': {
        const kids = this.kids(n);
        const body = kids[1] ? this.stmt(kids[1]) : [];
        return [this.node('LabeledStatement', n.from, n.to, { label: this.text(kids[0]), body: body[0] ?? null })];
      }
      // 呼び出しでないもの（go f）は、本物と同じく型の検査のエラー（check.js）
      case 'GoStatement': return [this.node('GoStatement', n.from, n.to, { call: this.expr(this.kids(n)[0]) })];
      case 'SelectStatement': return [this.selectStmt(n)];
      case 'SendStatement': return [this.sendStmt(n)];
      case 'TypeSwitchStatement': return [this.typeSwitchStmt(n)];
    }
    throw this.unsupported(`文（${n.name}）`, n, `statement (${n.name})`);
  }

  /** 代入・++/--・:=・式（if・for・switch の初期化の文にも） */
  simpleStmtExpr(n) {
    if (n.name === 'IncDecStatement') {
      const kids = this.kids(n);
      return this.node('UpdateExpression', n.from, n.to, { operator: this.text(kids[1]), prefix: false, argument: this.expr(kids[0]) });
    }
    const all = this.all(n);
    const opIdx = all.findIndex(k => k.name === '=' || k.name === 'UpdateOp');
    const operator = this.text(all[opIdx]);
    const left = all.slice(0, opIdx).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
    const right = all.slice(opIdx + 1).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
    if (left.length === 1 && right.length === 1) return this.node('AssignmentExpression', n.from, n.to, { operator, left: left[0], right: right[0] });
    return this.node('AssignmentExpression', n.from, n.to, { operator, targets: left, values: right });
  }

  /** if・for・switch の初期化の文 */
  simpleStmt(n) {
    if (!n) return null;
    if (n.name === 'VarDecl') return this.varDecl(n)[0];
    if (n.name === 'ExprStatement') return this.node('ExpressionStatement', n.from, n.to, { expression: this.expr(this.kids(n)[0]) });
    if (n.name === 'Assignment' || n.name === 'IncDecStatement') {
      return this.node('ExpressionStatement', n.from, n.to, { expression: this.simpleStmtExpr(n) });
    }
    if (n.name === 'SendStatement') return this.sendStmt(n);
    return this.node('ExpressionStatement', n.from, n.to, { expression: this.expr(n) });
  }

  /**
   * select 文：cases は SelectCase（default・send（SendStatement）・受信）。受信の case は recvExpr（<-ch の UnaryExpression）と、
   * 受け取った値を置く文 comm（v := <-ch は VariableDeclaration、v = <-ch は代入の ExpressionStatement。<-ch だけなら null）
   */
  selectStmt(n) {
    const block = this.kids(n).find(k => k.name === 'SelectBlock');
    const cases = [];
    let cur = null;
    for (const c of this.kids(block)) {
      if (c.name === 'Case') {
        const isDefault = this.all(c)[0].name === 'default';
        const op = isDefault ? null : this.kids(c)[0];
        let send = null, comm = null, recvExpr = null;
        if (op?.name === 'SendStatement') send = this.sendStmt(op);
        else if (op) {
          const all = this.all(op);
          if (all.some(k => k.name === ':=')) {
            const names = this.kids(op).filter(k => k.name === 'DefName').map(k => this.ident(k));
            const opIdx = all.findIndex(k => k.name === ':=');
            const values = all.slice(opIdx + 1).filter(k => /^[A-Z]/.test(k.name)).map(k => this.expr(k));
            comm = this.varNode(op, ':=', names, null, values);
            recvExpr = values[0];
          } else if (all.some(k => k.name === '=')) {
            const e = this.simpleStmtExpr(op);
            comm = this.node('ExpressionStatement', op.from, op.to, { expression: e });
            recvExpr = e.right ?? e.values[0];
          } else recvExpr = this.expr(this.kids(op)[0]);
        }
        cur = this.node('SelectCase', c.from, c.to, { default: isDefault, send, comm, recvExpr, consequent: [], head: { loc: this.pm.loc(c.from), end: this.pm.end(c.to) } });
        cases.push(cur);
      } else if (cur) {
        cur.consequent.push(...this.stmt(c));
      }
    }
    return this.node('SelectStatement', n.from, n.to, { cases });
  }

  /** ch <- v（送信。型の検査は check.js。評価はまだ。P7-002） */
  sendStmt(n) {
    const kids = this.kids(n);
    return this.node('SendStatement', n.from, n.to, { channel: this.expr(kids[0]), value: this.expr(kids[1]) });
  }

  isSimpleStmt(n) {
    return ['VarDecl', 'Assignment', 'IncDecStatement', 'ExprStatement', 'SendStatement'].includes(n.name);
  }

  ifStmt(n) {
    const kids = this.kids(n);
    let i = 0;
    let init = null;
    if (kids.length > 2 && this.isSimpleStmt(kids[0]) && kids[1].name !== 'Block') init = this.simpleStmt(kids[i++]);
    const test = this.expr(kids[i++]);
    const consequent = this.block(kids[i++]);
    let alternate = null;
    if (kids[i]) alternate = kids[i].name === 'IfStatement' ? this.ifStmt(kids[i]) : this.block(kids[i]);
    return this.node('IfStatement', n.from, n.to, { init, test, consequent, alternate });
  }

  forStmt(n) {
    const kids = this.kids(n);
    const body = this.block(kids[kids.length - 1]);
    const head = kids.length > 1 ? kids[0] : null;
    if (!head) return this.node('ForStatement', n.from, n.to, { init: null, test: null, update: null, body });
    if (head.name === 'ForClause') {
      const all = this.all(head);
      // ; で 3 つに分ける
      const parts = [[], [], []];
      let p = 0;
      for (const k of all) { if (k.name === ';') p++; else if (/^[A-Z]/.test(k.name)) parts[p].push(k); }
      return this.node('ForStatement', n.from, n.to, {
        init: parts[0][0] ? this.simpleStmt(parts[0][0]) : null,
        test: parts[1][0] ? this.expr(parts[1][0]) : null,
        update: parts[2][0] ? this.simpleStmt(parts[2][0]) : null,
        body,
      });
    }
    if (head.name === 'RangeClause') {
      const all = this.all(head);
      const r = all.findIndex(k => k.name === 'range');
      const op = all.find(k => k.name === ':=' || k.name === '=');
      const lhs = all.slice(0, r).filter(k => /^[A-Z]/.test(k.name)).map(k => (k.name === 'DefName' ? this.ident(k) : this.expr(k)));
      const right = this.expr(all.slice(r + 1).find(k => /^[A-Z]/.test(k.name)));
      // 変数のない for range X（range の前に `_ = ` を足して読んだもの。patchSemicolons）
      if (this.bare.has(head.from)) return this.node('ForOfStatement', n.from, n.to, { define: false, key: null, value: null, left: null, right, body });
      const left = lhs.length ? this.node('RangeVars', head.from, op ? op.from : head.from, { vars: lhs }) : null;
      return this.node('ForOfStatement', n.from, n.to, { define: op?.name === ':=', key: lhs[0] ?? null, value: lhs[1] ?? null, left, right, body });
    }
    // for 条件 { }
    return this.node('ForStatement', n.from, n.to, { init: null, test: this.expr(head), update: null, body });
  }

  switchStmt(n) {
    const kids = this.kids(n);
    const blockNode = kids.find(k => k.name === 'SwitchBlock');
    const before = kids.slice(0, kids.indexOf(blockNode));
    let init = null, discriminant = null;
    if (before.length === 2) { init = this.simpleStmt(before[0]); discriminant = this.expr(before[1]); }
    else if (before.length === 1) {
      // switch x の後で改行すると、行の終わりに ; が入り、x は初期化の文になる（条件のない switch。本物と同じ）
      const newline = /\n/.test(this.src.slice(before[0].to, blockNode.from));
      if ((this.isSimpleStmt(before[0]) && before[0].name !== 'ExprStatement') || newline) init = this.simpleStmt(before[0]);
      else discriminant = this.expr(before[0].name === 'ExprStatement' ? this.kids(before[0])[0] : before[0]);
    }
    const cases = [];
    let cur = null;
    for (const c of this.kids(blockNode)) {
      if (c.name === 'Case') {
        const isDefault = this.all(c)[0].name === 'default';
        const tests = isDefault ? [] : this.kids(c).map(k => this.expr(k));
        cur = this.node('SwitchCase', c.from, c.to, { default: isDefault, tests, test: tests[0] ?? null, consequent: [], head: { loc: this.pm.loc(c.from), end: this.pm.end(c.to) } });
        cases.push(cur);
      } else if (cur) {
        cur.consequent.push(...this.stmt(c));
      }
    }
    return this.node('SwitchStatement', n.from, n.to, { init, discriminant, cases });
  }

  /**
   * 型 switch（switch v := x.(type) { case int: … }）。SwitchStatement に typeSwitch（binding・expression）を付け、
   * case には値（tests）の代わりに型の並び（types。case nil は null）を付ける。当てはまった case で止まるのは値の switch と同じ
   */
  typeSwitchStmt(n) {
    const all = this.all(n);
    const blockNode = all.find(k => k.name === 'SwitchBlock');
    const semi = all.findIndex(k => k.name === ';');
    const init = semi >= 0 ? this.simpleStmt(all.slice(0, semi).find(k => /^[A-Z]/.test(k.name))) : null;
    const rest = all.slice(semi + 1, all.findIndex(k => k.name === '.' && all[all.indexOf(k) + 2]?.name === 'type'));
    const def = rest.find(k => k.name === 'DefName');
    const exprNode = rest.filter(k => /^[A-Z]/.test(k.name) && k.name !== 'DefName').pop();
    const binding = def ? this.ident(def) : null;
    const expression = this.expr(exprNode);
    const cases = [];
    let cur = null;
    for (const c of this.kids(blockNode)) {
      if (c.name === 'Case') {
        const isDefault = this.all(c)[0].name === 'default';
        const types = isDefault ? [] : this.kids(c).map(k => (k.name === 'TypeName' && this.text(k) === 'nil' ? null : this.type(k)));
        const typeNodes = isDefault ? [] : this.kids(c).map(k => ({ loc: this.pm.loc(k.from), text: this.text(k) }));
        cur = this.node('SwitchCase', c.from, c.to, { default: isDefault, tests: [], types, typeNodes, test: null, consequent: [], head: { loc: this.pm.loc(c.from), end: this.pm.end(c.to) } });
        cases.push(cur);
      } else if (cur) {
        cur.consequent.push(...this.stmt(c));
      }
    }
    return this.node('SwitchStatement', n.from, n.to, { init, discriminant: null, typeSwitch: { binding, expression }, cases });
  }

  // ── 式 ──

  expr(n) {
    const e = this.expr0(n);
    e.__lz = n;
    Object.defineProperty(e, '__lz', { enumerable: false });
    return e;
  }

  expr0(n) {
    // 演算子・後置の式は、平らにして優先順位で組み直す
    if (OPERATOR_NODES.has(n.name)) return this.rebuild(n);
    const k = this.kids(n);
    switch (n.name) {
      case 'VariableName': return this.ident(n);
      case 'Number': {
        const t = this.text(n);
        if (/i$/.test(t)) throw this.unsupported('複素数', n, 'complex numbers');
        const isFloatLit = /^0[xX]/.test(t) ? /[.pP]/.test(t) : /[.eE]/.test(t);
        if (isFloatLit) return this.node('Literal', n.from, n.to, { kind: 'float', value: parseFloatLiteral(t), raw: t });
        return this.node('Literal', n.from, n.to, { kind: 'int', value: parseIntLiteral(t), raw: t });
      }
      case 'String': {
        const r = unquote(this.text(n));
        if (!r.ok) throw new GoSyntaxError('文字列の中の \\ の後の文字が正しくありません', this.pm.loc(n.from + r.at), r.error, { raw: true });
        return this.node('Literal', n.from, n.to, { kind: 'string', value: r.bytes, raw: this.text(n) });
      }
      case 'Rune': {
        const v = runeValue(this.text(n));
        if (v === null) {
          const r = unquote(this.text(n));
          throw new GoSyntaxError('ルーンのリテラルの \\ の後の文字が正しくありません', this.pm.loc(n.from + r.at), r.error, { raw: true });
        }
        return this.node('Literal', n.from, n.to, { kind: 'rune', value: BigInt(v), raw: this.text(n) });
      }
      case 'Bool': return this.node('Identifier', n.from, n.to, { name: this.text(n) });
      case 'Nil': return this.node('Identifier', n.from, n.to, { name: 'nil' });
      case 'ParenthesizedExpr': {
        const e = this.expr(k[0]);
        const p = { ...e, loc: this.pm.loc(n.from), end: this.pm.end(n.to), range: [this.orig(n.from), this.orig(n.to)], paren: true };
        this.textRange.set(p, [n.from, n.to]);
        return p;
      }
      case 'Conversion':
        // []byte(s) など：型を呼び出し先にした呼び出し（検査が変換と見なす）
        return this.node('CallExpression', n.from, n.to, { callee: this.type(k[0]), arguments: [this.expr(k[1])], spread: false });
      case 'TypedLiteral':
        return this.compositeLit(n, this.type(k[0]), k[1]);
      case 'LiteralValue':
        return this.compositeLit(n, null, n);
      case 'FunctionLiteral': {
        const params = this.params(k[0]);
        let i = 1;
        let results = [];
        if (k[i] && k[i].name !== 'Block') results = this.results(k[i++]);
        const body = this.block(k[i]);
        body.functionBody = true;
        return this.node('FunctionExpression', n.from, n.to, { id: null, params, results, body, bodyEnd: this.pm.loc(k[i].to - 1) });
      }
      case 'ParameterizedExpr': {
        // 型引数を書いた総称関数（Max[int]）：名前に型引数の並びを付ける
        // iter.Seq[int](f)：パッケージの総称型への変換（P8-005）。パッケージの総称関数（slices.Max[int]）は検査が「まだ」にする
        // `@lezer/go` は、添字で取り出した関数の呼び出し s[i](x)・t.fs[i](x) も、同じ形（型引数）に読む。名前が変数かどうかは
        // 検査でないと分からないので、添字として読んだ形（asIndex）も付けておき、検査が選ぶ（台帳 XR-071）
        const targs = this.kids(k[1]);
        const index = targs.length === 1 ? this.typeAsExpr(targs[0]) : null;
        const asIndex = index && this.node('MemberExpression', n.from, n.to, { object: this.expr(k[0]), property: index, computed: true });
        const withIndex = (node) => { if (asIndex) Object.defineProperty(node, 'asIndex', { value: asIndex, enumerable: false }); return node; };
        if (k[0].name === 'SelectorExpr' && this.kids(k[0]).every(x => x.name === 'VariableName' || x.name === 'FieldName')) {
          return withIndex(this.node('TypeExpr', n.from, n.to, { kind: 'inst', name: this.text(k[0]), qualified: true, args: targs.map(t => this.type(t)) }));
        }
        if (k[0].name !== 'VariableName') {
          if (asIndex) return asIndex;   // a.b.c[i](x)：総称関数ではありえないので、添字
          throw this.unsupported('パッケージの総称関数', n, 'generic functions of packages');
        }
        return withIndex(this.node('Identifier', n.from, n.to, { name: this.text(k[0]), typeArgs: targs.map(t => this.type(t)) }));
      }
    }
    if (this.isTypeNode(n)) return this.type(n);
    throw this.unsupported(`式（${n.name}）`, n, `expression (${n.name})`);
  }

  /** 型として読まれた添字（s[i](x) の i・a.b・*p・(i)）を、式として読み直す。式にならない形（[]int など）は null */
  typeAsExpr(n) {
    const k = this.kids(n);
    switch (n.name) {
      case 'TypeName': case 'VariableName': return this.ident(n);
      case 'QualifiedType':
        return this.node('MemberExpression', n.from, n.to, { object: this.ident(k[0]), property: this.ident(k[1]), computed: false });
      case 'PointerType': {
        const arg = this.typeAsExpr(k[0]);
        return arg && this.node('UnaryExpression', n.from, n.to, { operator: '*', prefix: true, argument: arg });
      }
      case 'ParenthesizedType': {
        const e = this.typeAsExpr(k[0]);
        if (!e) return null;
        const p = { ...e, loc: this.pm.loc(n.from), end: this.pm.end(n.to), range: [this.orig(n.from), this.orig(n.to)], paren: true };
        this.textRange.set(p, [n.from, n.to]);
        return p;
      }
    }
    return null;
  }

  isTypeNode(n) {
    return ['SliceType', 'ArrayType', 'MapType', 'PointerType', 'StructType', 'FunctionType', 'InterfaceType', 'ChannelType', 'TypeName', 'QualifiedType', 'ParenthesizedType'].includes(n.name);
  }

  /** {…}（型を省いた入れ子のものは typeExpr が null） */
  compositeLit(n, typeExpr, valueNode) {
    const elements = [];
    for (const el of this.kids(valueNode).filter(x => x.name === 'Element')) {
      const kids = this.kids(el);
      const keyNode = kids.find(x => x.name === 'Key');
      const valNode = kids.filter(x => x.name !== 'Key')[0];
      let key = null;
      if (keyNode) {
        const kk = this.kids(keyNode)[0];
        key = kk.name === 'LiteralValue' ? this.compositeLit(kk, null, kk) : this.expr(kk);
      }
      const value = valNode.name === 'LiteralValue' ? this.compositeLit(valNode, null, valNode) : this.expr(valNode);
      elements.push({ key, value });
    }
    return this.node('CompositeLiteral', n.from, n.to, { typeExpr, elements });
  }

  /**
   * 式の木を、被演算子・前置の演算子・後置・二項演算子の並びにする（ソースの順）
   * @returns {Array<{ k: 'operand'|'unary'|'binary'|'postfix', … }>}
   */
  flatten(n, out = []) {
    const all = this.all(n);
    switch (n.name) {
      case 'BinaryExp':
        this.flatten(all[0], out);
        out.push({ k: 'binary', op: this.text(all[1]), node: all[1] });
        this.flatten(all[2], out);
        return out;
      case 'UnaryExp': {
        const op = this.text(all[0]);
        out.push({ k: 'unary', op, from: all[0].from });
        this.flatten(all[1], out);
        return out;
      }
      case 'CallExpr': {
        const calleeNode = all[0];
        if (/^[a-z]/.test(calleeNode.name)) out.push({ k: 'operand', keyword: calleeNode });   // make（キーワード扱いの字句）
        else this.flatten(calleeNode, out);
        const argsNode = all.find(c => c.name === 'Arguments');
        out.push({ k: 'postfix', kind: 'call', node: argsNode, to: n.to });
        return out;
      }
      case 'SelectorExpr':
        this.flatten(all[0], out);
        out.push({ k: 'postfix', kind: 'select', name: all.find(c => c.name === 'FieldName'), to: n.to });
        return out;
      case 'IndexExpr': {
        this.flatten(all[0], out);
        const idx = all.slice(1).filter(c => /^[A-Z]/.test(c.name));
        if (idx.length > 1) throw this.unsupported('型パラメータ（ジェネリクス）', n, 'type parameters');
        out.push({ k: 'postfix', kind: 'index', index: idx[0], to: n.to });
        return out;
      }
      case 'SliceExpr': {
        this.flatten(all[0], out);
        const parts = [null, null, null];
        let p = 0;
        for (const c of all.slice(1)) {
          if (c.name === ':') p++;
          else if (/^[A-Z]/.test(c.name)) parts[p] = c;
        }
        out.push({ k: 'postfix', kind: 'slice', parts, full: p === 2, to: n.to });
        return out;
      }
      case 'TypeAssertion':
        this.flatten(all[0], out);
        out.push({ k: 'postfix', kind: 'assert', typeNode: this.kids(n)[1], to: n.to });
        return out;
    }
    out.push({ k: 'operand', node: n });
    return out;
  }

  /** 平らにした並びを Go の優先順位で組み直す */
  rebuild(n) {
    const items = this.flatten(n);
    let i = 0;
    const binary = (minPrec) => {
      let left = unary();
      while (i < items.length && items[i].k === 'binary' && BIN_PREC[items[i].op] >= minPrec) {
        const op = items[i++].op;
        const right = binary(BIN_PREC[op] + 1);
        const type = op === '&&' || op === '||' ? 'LogicalExpression' : 'BinaryExpression';
        left = this.node(type, this.tfrom(left), this.tto(right), { operator: op, left, right });
      }
      return left;
    };
    const unary = () => {
      const it = items[i];
      if (it.k === 'unary') {
        i++;
        const arg = unary();
        return this.node('UnaryExpression', it.from, this.tto(arg), { operator: it.op, prefix: true, argument: arg });
      }
      i++;
      let e;
      if (it.keyword) e = this.node('Identifier', it.keyword.from, it.keyword.to, { name: this.text(it.keyword) });
      else e = this.expr(it.node);
      while (i < items.length && items[i].k === 'postfix') e = this.postfix(e, items[i++]);
      return e;
    };
    const e = binary(1);
    if (i !== items.length) throw this.unsupported('この式の形', n, 'this expression form');
    return e;
  }

  /** 後置（呼び出し・セレクタ・添字・スライス・型アサーション）を被演算子 e に付ける */
  postfix(e, p) {
    const from = this.tfrom(e);
    switch (p.kind) {
      case 'call': {
        const args = this.kids(p.node).map(a => (this.isTypeNode(a) ? this.type(a) : this.expr(a)));
        const spread = this.all(p.node).some(c => c.name === '...');
        return this.node('CallExpression', from, p.to, { callee: e, arguments: args, spread });
      }
      case 'select':
        return this.node('MemberExpression', from, p.to, { object: e, property: this.ident(p.name), computed: false });
      case 'index':
        return this.node('MemberExpression', from, p.to, { object: e, property: this.expr(p.index), computed: true });
      case 'slice': {
        const [low, high, max] = p.parts.map(x => (x ? this.expr(x) : null));
        return this.node('SliceExpression', from, p.to, { object: e, low, high, max, full: p.full });
      }
      case 'assert':
        return this.node('TypeAssertion', from, p.to, { expression: e, typeExpr: this.type(p.typeNode) });
    }
    throw new Error(`postfix: ${p.kind}`);
  }
}

// ── 構文エラーの説明 ───────────────────────────────────────────────────────────

/** 木の最初の誤りの位置 */
function firstErrorPos(tree, text) {
  let pos = null;
  tree.iterate({
    enter(n) {
      if (pos !== null) return false;
      if (n.type.isError) { pos = n.from; return false; }
      return undefined;
    },
  });
  return pos;
}

/** かっこの対応を字句で調べ、閉じていないかっこ・余分な閉じかっこを見つける */
function bracketProblem(toks) {
  const stack = [];
  const pairs = { ')': '(', ']': '[', '}': '{' };
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    if (tk.t !== 'op') continue;
    if ('([{'.includes(tk.v)) stack.push(i);
    else if (pairs[tk.v]) {
      const open = stack.pop();
      if (open === undefined || toks[open].v !== pairs[tk.v]) {
        // ( [ を閉じずに } が来た：閉じていない ( [ として説明する
        if (open !== undefined && '(['.includes(toks[open].v)) return { kind: 'unclosed', open };
        return { kind: 'mismatch', at: i, open };
      }
    }
  }
  if (stack.length) return { kind: 'unclosed', open: stack[stack.length - 1] };
  return null;
}

/**
 * 構文エラーを、本物の go の文面で作る（よくある形。docs/phase0-report.md 4 節）
 * @returns {GoSyntaxError}
 */
function syntaxError(src, pm, errPos) {
  const toks = tokenize(src);
  const err = (tk, ja, go) => new GoSyntaxError(ja, pm.loc(tk.from), go);
  const idxAt = (pos) => {
    const i = toks.findIndex(t => t.to > pos || (t.t === 'semi' && t.from >= pos) || t.t === 'eof');
    return i < 0 ? toks.length - 1 : i;
  };
  // 使えない文字（@・$ など）。本物は syntax error: を付けない
  const bad = toks.find(t => t.t === 'bad');
  if (bad) {
    const cp = bad.v.codePointAt(0);
    return new GoSyntaxError(`${bad.v} は Go のプログラムには書けない文字です`, pm.loc(bad.from),
      `invalid character U+${cp.toString(16).toUpperCase().padStart(4, '0')} '${bad.v}'`, { raw: true });
  }
  const br = bracketProblem(toks);
  // 複合リテラルの { を ) ] で閉じた
  if (br?.kind === 'mismatch' && br.open !== undefined && toks[br.open].v === '{') {
    const before = toks[br.open - 1];
    if (before && (before.t === 'name' || before.v === ']' || before.v === '}')) {
      const tk = toks[br.at];
      return err(tk, `{ … } は } で閉じます（${tk.v} ではありません。, が足りないかもしれません）`, `unexpected ${describeToken(tk)} in composite literal; possibly missing comma or }`);
    }
  }
  // 閉じていないかっこ（( の中で改行した・{ を閉じずにファイルが終わった）
  if (br?.kind === 'unclosed') {
    const open = toks[br.open];
    if (open.v === '{') {
      const eof = toks[toks.length - 1];
      return err(eof, '} が足りません（{ と } の数が合っていません）', 'unexpected EOF, expected }');
    }
    // ( [ の後の最初の改行
    let depth = 0;
    for (let i = br.open; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'op' && '([{'.includes(t.v)) depth++;
      if (t.t === 'op' && ')]}'.includes(t.v)) depth--;
      if (depth === 1 && t.t === 'semi' && t.auto) {
        const close = open.v === '(' ? ')' : ']';
        const prev = toks[br.open - 1];
        const isCall = open.v === '(' && prev && (prev.t === 'name' || (prev.t === 'op' && [')', ']'].includes(prev.v)));
        if (isCall) return err(t, `関数の呼び出しの ( が閉じていません（, か ) が足りません）`, 'unexpected newline in argument list; possibly missing comma or )');
        return err(t, `( が閉じていません（${close} が足りません）`, `unexpected newline, expected ${close}`);
      }
    }
  }
  // 複合リテラルの { の中で改行した（, を忘れた）
  {
    const stack = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'op' && '([{'.includes(t.v)) stack.push(i);
      else if (t.t === 'op' && ')]}'.includes(t.v)) stack.pop();
      else if (t.t === 'semi' && t.auto && stack.length) {
        const o = toks[stack[stack.length - 1]];
        const before = toks[stack[stack.length - 1] - 1];
        if (o.v === '{' && before && (before.t === 'name' || before.v === ']' || before.v === '}') && t.from < errPos + 1 && i > stack[stack.length - 1] + 1) {
          const opener = toks.slice(0, stack[stack.length - 1]).reverse().find(x => x.t === 'keyword' && ['if', 'for', 'switch', 'func'].includes(x.v) && x.from >= lineStart(src, o.from));
          if (!opener) return err(t, '{ … } の中の要素の間には , を書きます（最後の要素の後で改行するなら , を付けます）', 'unexpected newline in composite literal; possibly missing comma or }');
        }
      }
    }
  }
  let i = idxAt(errPos);
  // 誤りが { の位置なら、その前の自動のセミコロン（改行）を見る
  if (toks[i]?.v === '{' && toks[i - 1]?.t === 'semi' && toks[i - 1].auto) i--;
  const tk = toks[i];
  const prev = toks[i - 1];
  // 文の外の文（x := 1 を関数の外に書いた）
  {
    let depth = 0;
    for (let k = 0; k <= i && k < toks.length; k++) {
      const t = toks[k];
      if (t.t === 'op' && t.v === '{') depth++;
      if (t.t === 'op' && t.v === '}') depth--;
      const startOfLine = k === 0 || toks[k - 1].t === 'semi';
      if (depth === 0 && startOfLine && (t.t === 'name' || (t.t === 'keyword' && ['if', 'for', 'switch', 'return'].includes(t.v)))) {
        return err(t, '関数の外には、宣言（func・var・const・type・import）だけを書きます', 'non-declaration statement outside function body');
      }
    }
  }
  // func main() の後で改行して { を書いた
  if (tk.t === 'semi' && tk.auto && toks[i + 1]?.v === '{') {
    const nx = toks[i + 1];
    const kw = toks.slice(0, i).reverse().find(x => x.t === 'keyword' && ['if', 'for', 'switch', 'func', 'else'].includes(x.v) && x.from >= lineStart(src, tk.from));
    if (kw && (kw.v === 'if' || kw.v === 'for' || kw.v === 'switch')) {
      return err(tk, `${kw.v} の { は、${kw.v} と同じ行に書きます（Go では、行の終わりに ; が自動で入ります）`, `unexpected newline, expected { after ${kw.v} clause`);
    }
    return err(nx, '{ は、前の行の終わりに書きます（Go では、行の終わりに ; が自動で入ります）', 'unexpected semicolon or newline before {');
  }
  if (tk.t === 'semi' && tk.auto && toks[i - 1] && ['if', 'for'].some(k => toks.slice(0, i).reverse().find(x => x.t === 'keyword' && x.from >= lineStart(src, tk.from))?.v === k)) {
    const kw = toks.slice(0, i).reverse().find(x => x.t === 'keyword' && x.from >= lineStart(src, tk.from));
    return err(tk, `${kw.v} の { は、${kw.v} と同じ行に書きます（Go では、行の終わりに ; が自動で入ります）`, `unexpected newline, expected { after ${kw.v} clause`);
  }
  // } の後の改行の次の else
  if (tk.t === 'keyword' && tk.v === 'else') {
    return err(tk, 'else は、前の } と同じ行に書きます（} else {）', 'unexpected keyword else, expected }');
  }
  // 式があるはずの所に記号・} がある（x = = 1・var x int = ）
  const exprStart = (t) => ['name', 'int', 'float', 'rune', 'string', 'imag'].includes(t.t) || (t.t === 'op' && ['(', '[', '-', '+', '!', '^', '*', '&', '<-'].includes(t.v)) || (t.t === 'keyword' && ['func', 'map', 'struct'].includes(t.v));
  const wantsExpr = (t) => t && t.t === 'op' && ['=', ':=', '+=', '-=', '*=', '/=', '%=', '+', '-', '*', '/', '%', '==', '!=', '<', '>', '<=', '>=', '&&', '||', ','].includes(t.v);
  {
    let k = i;
    // 自動のセミコロンの後の } など
    let cand = tk;
    let before = prev;
    if (cand.t === 'semi' && cand.auto && wantsExpr(before)) { k = i + 1; cand = toks[k]; }
    if (wantsExpr(before) && !exprStart(cand) && cand.t !== 'eof') {
      return err(cand, `${before.v} の後に式（値）を書きます`, `unexpected ${describeToken(cand)}, expected expression`);
    }
    if (wantsExpr(toks[i - 1]) && tk.t === 'semi' && tk.auto) {
      const nx = toks[i + 1];
      return err(nx, `${toks[i - 1].v} の後に式（値）を書きます`, `unexpected ${describeToken(nx)}, expected expression`);
    }
  }
  // 文の終わりの後に、続きがある（int x = 1・while true {・x++ ++）
  {
    // 誤りの位置の前の、同じ行の字句から、文の終わりに当たる字句を探す
    const lineToks = toks.filter(t => t.from >= lineStart(src, tk.from) && t.to <= tk.to && t.t !== 'semi');
    if (lineToks.length >= 2) {
      const first = lineToks[0];
      const second = lineToks[1];
      if (first.t === 'name' && first.v === 'while') {
        return err(second, 'Go には while はありません。くり返しは for で書きます（for 条件 { … }）', `unexpected ${describeToken(second)} at end of statement`);
      }
      if (first.t === 'name' && (second.t === 'name' || second.t === 'int' || second.t === 'string')) {
        return err(second, `${first.v} の後に続けて ${second.v} を書くことはできません（Go の型は、変数の名前の後に書きます：var ${second.v} ${first.v}）`,
          `unexpected ${describeToken(second)} at end of statement`);
      }
      const atEnd = lineToks.find((t, j) => j > 0 && lineToks[j - 1].t === 'op' && ['++', '--'].includes(lineToks[j - 1].v));
      if (atEnd) return err(atEnd, `${lineToks.find(t => t.v === '++' || t.v === '--').v} の後に続けて書くことはできません`, `unexpected ${describeToken(atEnd)} at end of statement`);
    }
  }
  return err(tk, `ここで ${describeToken(tk)} は書けません`, `unexpected ${describeToken(tk)}`);
}

/**
 * 行の終わりの自動のセミコロン（Go の仕様の Semicolons）が入る所の誤りを、木と字句で調べる。`@lezer/go` は自動のセミコロンを
 * 入れない所があり、本物ではエラーになるプログラムを読めてしまう（if の { を次の行に書いた・複合リテラル・引数の中の改行）
 * @returns {GoSyntaxError|null} いちばん前の誤り
 */
function newlineError(tree, toks, pm, orig) {
  const at = (pos) => {
    let lo = 0, hi = toks.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (toks[mid].from < pos) lo = mid + 1; else hi = mid; }
    return lo;
  };
  let best = null;
  const found = (tk, ja, go) => {
    if (!best || tk.from < best.pos) best = { pos: tk.from, err: new GoSyntaxError(ja, pm.loc(orig(tk.from)), go) };
  };
  tree.iterate({
    enter(n) {
      const name = n.name;
      if (name === 'Block' || name === 'SwitchBlock') {
        const i = at(n.from);
        const prev = toks[i - 1];
        const parent = n.node.parent?.name;
        if (prev?.t === 'semi' && prev.auto && ['IfStatement', 'ForStatement'].includes(parent)) {
          const kw = { IfStatement: 'if', ForStatement: 'for' }[parent];
          // 条件だけの for（for x > 0）：改行で入った ; のあと、本物は条件を待つ
          const head = toks.slice(at(n.node.parent.from), at(n.from) - 1);
          if (kw === 'for' && !head.some(t => t.t === 'semi') && !head.some(t => t.v === 'range')) {
            found(toks[at(n.from)], 'for の { は、for と同じ行に書きます（Go では、行の終わりに ; が自動で入ります）', 'unexpected {, expected for loop condition');
          } else {
            found(prev, `${kw} の { は、${kw} と同じ行に書きます（Go では、行の終わりに ; が自動で入ります）`, `unexpected newline, expected { after ${kw} clause`);
          }
        }
      }
      const inside = { LiteralValue: ['}', '{ … } の中の要素の間には , を書きます（最後の要素の後で改行するなら , を付けます）', 'unexpected newline in composite literal; possibly missing comma or }'],
        Arguments: [')', '関数の呼び出しの ( … ) の中で改行するときは、行の終わりに , を書きます（, か ) が足りません）', 'unexpected newline in argument list; possibly missing comma or )'],
        ParenthesizedExpr: [')', '( が閉じていません（) が足りません）', 'unexpected newline, expected )'] }[name];
      if (inside) {
        let depth = 0;
        for (let i = at(n.from); i < toks.length && toks[i].from < n.to; i++) {
          const t = toks[i];
          if (t.t === 'op' && '([{'.includes(t.v)) depth++;
          else if (t.t === 'op' && ')]}'.includes(t.v)) depth--;
          else if (t.t === 'semi' && t.auto && depth === 1) { found(t, inside[1], inside[2]); break; }
        }
      }
      return undefined;
    },
  });
  return best?.err ?? null;
}

/** 行・桁 → ソースの位置 */
function sourceOffset(src, loc) {
  let off = 0;
  for (let l = 1; l < loc.line; l++) off = src.indexOf('\n', off) + 1;
  return off + loc.column - 1;
}

function lineStart(src, pos) {
  return src.lastIndexOf('\n', pos - 1) + 1;
}

/**
 * `@lezer/go` が、行の終わりの true・false・生文字列（`…`）の後にセミコロンを自動で入れない（次の行が読めない）ので、
 * 読む前に、その字句の直後に ; を足す（docs/phase0-report.md 4 節）。行の終わりに足すので、行・桁は変わらない。
 * 変数のない `for range X {}`（Go 1.22 から書ける）は @lezer/go の文法にないので、range の前に `_ = ` を足して読み、
 * 足した `_` の位置を bare に入れる（forStmt が変数のない ForOfStatement にする）。
 * 位置（行・桁）は、足した文字を除いた元のソースの位置に戻して数える（Converter の pm）
 * @returns {{ text: string, inserted: number[], bare: Set<number> }} inserted は足した文字の位置（足した後の文字列での位置）
 */
export function patchSemicolons(source) {
  const toks = tokenize(source);
  const at = [];
  for (let i = 1; i < toks.length; i++) {
    const t = toks[i], prev = toks[i - 1];
    if (t.t === 'keyword' && t.v === 'range' && prev.t === 'keyword' && prev.v === 'for') at.push({ p: t.from, s: '_ = ' });
    if (t.t !== 'semi' || !t.auto) continue;
    if ((prev.t === 'name' && (prev.v === 'true' || prev.v === 'false')) || (prev.t === 'string' && prev.v[0] === '`')) at.push({ p: prev.to, s: ';' });
  }
  at.sort((a, b) => a.p - b.p);
  let text = '', last = 0;
  const inserted = [];
  const bare = new Set();
  for (const { p, s } of at) {
    text += source.slice(last, p);
    if (s !== ';') bare.add(text.length);
    for (const c of s) { text += c; inserted.push(text.length - 1); }
    last = p;
  }
  return { text: text + source.slice(last), inserted, bare };
}

/**
 * ソースを読んで AST にする
 * @param {string} source
 * @throws {GoSyntaxError}
 */
export function parse(source) {
  const pm = positionMapper(source);
  // BOM（U+FEFF）：本物はファイルの先頭のものだけを読み飛ばし、途中のもの（文字列・コメントの中も）は誤りにする。
  // 先頭のものは空白に置き換えて読む（位置は変わらない）。表示に使う ast.source は元のまま
  const bom = source.indexOf('﻿', 1);
  if (bom >= 0) {
    throw new GoSyntaxError('ファイルの途中に BOM（U+FEFF。目に見えない文字）があります。消してください', pm.loc(bom),
      'invalid BOM in the middle of the file', { raw: true });
  }
  const src = source.startsWith('﻿') ? ` ${source.slice(1)}` : source;
  const { text, inserted, bare } = patchSemicolons(src);
  const tree = goParser.parse(text);
  const errPos = firstErrorPos(tree, text);
  const orig = (p) => p - inserted.filter(q => q < p).length;
  const nl = newlineError(tree, tokenize(text), pm, orig);
  if (nl && (errPos === null || orig(errPos) >= sourceOffset(source, nl.loc))) throw nl;
  if (errPos !== null) {
    // 型引数を 2 つ以上書いた総称関数の値（f := Pair[string, int]・slices.Max[[]int]）：本物は通すが、@lezer/go は後ろに ( が来るものとして読み、誤りにする（台帳 XR-055）
    let at = null;
    tree.iterate({ from: errPos, to: errPos, enter(n) { if (!at && n.type.isError && n.from === errPos) at = n.node; } });
    const prev = at?.prevSibling;
    if (prev?.name === 'ParameterizedExpr' && at.parent?.name === 'CallExpr') {
      throw new GoUnsupportedError('型引数を 2 つ以上書いた総称関数・パッケージの総称関数を、呼び出さずに値として使うこと', pm.loc(orig(prev.from)), 'generic function value with type arguments of this form');
    }
    throw syntaxError(src, pm, orig(errPos));
  }
  const cv = new Converter(text, inserted, bare, src);
  const ast = cv.sourceFile(tree.topNode);
  ast.source = source;
  return ast;
}
