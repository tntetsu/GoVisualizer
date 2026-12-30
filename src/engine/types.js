/**
 * types.js — Go の型（ADR-002）
 *
 * 型は GoType のインスタンス（クラスなので、トレースの複製は参照のまま持つ。core/clone.js）。
 * - basic：int・int8〜64・uint〜uint64・uintptr・float32・float64・string・bool（byte は uint8、rune は int32 の別名）
 * - untyped：型の決まっていない定数（untyped int・float・rune・string・bool・nil）
 * - array・slice・map・pointer・struct・func・iface（インターフェース）・tuple（複数の戻り値）
 * - named：type で名前を付けた型（underlying が中身、methods がメソッド）
 */

export class GoType {
  constructor(kind, props) {
    this.kind = kind;
    Object.assign(this, props);
  }
  toString() { return typeString(this); }
}

const basic = (name, cls, bits = 0, signed = false) => new GoType('basic', { name, cls, bits, signed });

/** 名前の決まった型 */
export const T = {
  int: basic('int', 'int', 64, true),
  int8: basic('int8', 'int', 8, true),
  int16: basic('int16', 'int', 16, true),
  int32: basic('int32', 'int', 32, true),
  int64: basic('int64', 'int', 64, true),
  uint: basic('uint', 'int', 64, false),
  uint8: basic('uint8', 'int', 8, false),
  uint16: basic('uint16', 'int', 16, false),
  uint32: basic('uint32', 'int', 32, false),
  uint64: basic('uint64', 'int', 64, false),
  uintptr: basic('uintptr', 'int', 64, false),
  float32: basic('float32', 'float', 32, true),
  float64: basic('float64', 'float', 64, true),
  string: basic('string', 'string'),
  bool: basic('bool', 'bool'),
  invalid: new GoType('invalid', { name: 'invalid type' }),
};
// byte・rune は別名（同じ型）。型の名前の表示は本物と同じく uint8・int32（エラーの文面は byte・rune のこともあるが、Phase 0 では扱わない）
T.byte = T.uint8;
T.rune = T.int32;

/** 型の決まっていない定数の型 */
export const U = {
  int: new GoType('untyped', { name: 'untyped int', cls: 'int' }),
  rune: new GoType('untyped', { name: 'untyped rune', cls: 'int' }),
  float: new GoType('untyped', { name: 'untyped float', cls: 'float' }),
  string: new GoType('untyped', { name: 'untyped string', cls: 'string' }),
  bool: new GoType('untyped', { name: 'untyped bool', cls: 'bool' }),
  nil: new GoType('untyped', { name: 'untyped nil', cls: 'nil' }),
};

export const isUntyped = (t) => t?.kind === 'untyped';

// ── 作る ───────────────────────────────────────────────────────────────────────

export const arrayOf = (elem, len) => new GoType('array', { elem, len });
export const sliceOf = (elem) => new GoType('slice', { elem });
export const mapOf = (key, elem) => new GoType('map', { key, elem });
export const pointerTo = (elem) => new GoType('pointer', { elem });
/** fields：[{ name, type, embedded }] */
export const structOf = (fields) => new GoType('struct', { fields });
/** names：引数・結果の名前（{ params, results }。null は名前なし）。型が同じかには関わらず、エラーの文面の書き方にだけ使う（本物の types2 と同じ） */
export const funcOf = (params, results, variadic = false, names = null) => new GoType('func', { params, results, variadic, names });
/** methods：[{ name, type }] */
export const ifaceOf = (methods) => new GoType('iface', { methods });
export const tupleOf = (types) => new GoType('tuple', { types });
/** チャネルの型。dir：'both'（chan T）・'send'（chan<- T）・'recv'（<-chan T） */
export const chanOf = (elem, dir = 'both') => new GoType('chan', { elem, dir });
export const named = (name, underlying = null) => new GoType('named', { name, underlying, methods: new Map() });

/** 空のインターフェース（any） */
export const ANY = ifaceOf([]);
/** error 型（Error() string を持つインターフェース） */
export const ERROR = named('error', ifaceOf([{ name: 'Error', type: funcOf([], [T.string]) }]));
ERROR.predeclared = true;
/** errors.New が返す値の型（本物は *errors.errorString） */
export const ERROR_STRING = pointerTo(named('errors.errorString', structOf([{ name: 's', type: T.string }])));
/** fmt.Errorf が %w を 1 つ含むときに返す値の型（本物は *fmt.wrapError。値は { __type__: 'GoError', msg, wrapped }） */
export const WRAP_ERROR = pointerTo(named('fmt.wrapError', structOf([{ name: 'msg', type: T.string }, { name: 'err', type: ERROR }])));
/** %w を 2 つ以上含むときの型（本物は *fmt.wrapErrors。値は { __type__: 'GoError', msg, wrappedList }） */
export const WRAP_ERRORS = pointerTo(named('fmt.wrapErrors', structOf([{ name: 'msg', type: T.string }, { name: 'errs', type: sliceOf(ERROR) }])));
/** errors.Join の値の型（本物は *errors.joinError。値は { __type__: 'GoError', msg, wrappedList }） */
export const JOIN_ERROR = pointerTo(named('errors.joinError', structOf([{ name: 'errs', type: sliceOf(ERROR) }])));
WRAP_ERROR.builtinError = true;
WRAP_ERRORS.builtinError = true;
JOIN_ERROR.builtinError = true;

// ── 調べる ─────────────────────────────────────────────────────────────────────

/** 名前を付けた型の中身 */
export const under = (t) => (t?.kind === 'named' ? t.underlying : t);

export const isInteger = (t) => { const u = under(t); return (u?.kind === 'basic' || u?.kind === 'untyped') && u.cls === 'int'; };
export const isFloat = (t) => { const u = under(t); return (u?.kind === 'basic' || u?.kind === 'untyped') && u.cls === 'float'; };
export const isNumeric = (t) => isInteger(t) || isFloat(t);
export const isString = (t) => { const u = under(t); return (u?.kind === 'basic' || u?.kind === 'untyped') && u.cls === 'string'; };
export const isBoolean = (t) => { const u = under(t); return (u?.kind === 'basic' || u?.kind === 'untyped') && u.cls === 'bool'; };
export const isIface = (t) => under(t)?.kind === 'iface';
export const isPointer = (t) => under(t)?.kind === 'pointer';
export const isStruct = (t) => under(t)?.kind === 'struct';
export const isArray = (t) => under(t)?.kind === 'array';
export const isSlice = (t) => under(t)?.kind === 'slice';
export const isMap = (t) => under(t)?.kind === 'map';
export const isFunc = (t) => under(t)?.kind === 'func';
export const isChan = (t) => under(t)?.kind === 'chan';
/** 値として中身を持つ型（代入で中身を写す。配列・構造体） */
export const isAggregate = (t) => isArray(t) || isStruct(t);
/** nil になれる型 */
export const isNillable = (t) => ['pointer', 'slice', 'map', 'func', 'iface', 'chan'].includes(under(t)?.kind);

/** 型が同じか（名前を付けた型は同じものだけ。ほかは形で比べる） */
export function identical(a, b) {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'array': return a.len === b.len && identical(a.elem, b.elem);
    case 'slice': case 'pointer': return identical(a.elem, b.elem);
    case 'map': return identical(a.key, b.key) && identical(a.elem, b.elem);
    case 'chan': return a.dir === b.dir && identical(a.elem, b.elem);
    case 'struct':
      return a.fields.length === b.fields.length
        && a.fields.every((f, i) => f.name === b.fields[i].name && !!f.embedded === !!b.fields[i].embedded && identical(f.type, b.fields[i].type));
    case 'func':
      return a.variadic === b.variadic && a.params.length === b.params.length && a.results.length === b.results.length
        && a.params.every((p, i) => identical(p, b.params[i])) && a.results.every((r, i) => identical(r, b.results[i]));
    case 'iface':
      return a.methods.length === b.methods.length
        && a.methods.every(m => b.methods.some(n => n.name === m.name && identical(m.type, n.type)));
    case 'tuple': return a.types.length === b.types.length && a.types.every((t, i) => identical(t, b.types[i]));
  }
  return false;
}

/** 比べられる型か（== が使える） */
export function comparable(t) {
  const u = under(t);
  switch (u.kind) {
    case 'slice': case 'map': case 'func': return false;
    case 'array': return comparable(u.elem);
    case 'struct': return u.fields.every(f => comparable(f.type));
  }
  return true;
}

/**
 * 型の書き方（本物のエラーの文面と同じ。パッケージ main の型は名前だけ）。
 * qualified：%T と同じく main.Point と書く
 */
export function typeString(t, qualified = false) {
  if (!t) return '?';
  const s = (x) => typeString(x, qualified);
  switch (t.kind) {
    case 'basic': case 'untyped': case 'invalid': return t.name;
    case 'named':
      // 総称型の実体（ADR-007）：Pair[string,int]、%T では main.Pair[main.Point,int]
      if (t.generic && qualified) return `${t.generic.base.includes('.') ? '' : 'main.'}${t.generic.base}[${t.generic.targs.map(s).join(',')}]`;
      return qualified && !t.predeclared && !t.name.includes('.') ? `main.${t.name}` : t.name;
    case 'array': return `[${t.len}]${s(t.elem)}`;
    case 'slice': return `[]${s(t.elem)}`;
    case 'map': return `map[${s(t.key)}]${s(t.elem)}`;
    case 'pointer': return `*${s(t.elem)}`;
    case 'chan': {
      // chan (<-chan int)：向きのないチャネルの要素が受信だけのチャネルなら、本物と同じくかっこで囲む
      const e = t.dir === 'both' && t.elem.kind === 'chan' && t.elem.dir === 'recv' ? `(${s(t.elem)})` : s(t.elem);
      return `${t.dir === 'recv' ? '<-chan' : t.dir === 'send' ? 'chan<-' : 'chan'} ${e}`;
    }
    case 'struct':
      // %T・panic の文面（qualified）は、本物（reflect）と同じく struct { x int; y string }
      if (qualified) return t.fields.length ? `struct { ${t.fields.map(f => (f.embedded ? s(f.type) : `${f.name} ${s(f.type)}`)).join('; ')} }` : 'struct {}';
      return `struct{${t.fields.map(f => (f.embedded ? s(f.type) : `${f.name} ${s(f.type)}`)).join('; ')}}`;
    case 'func': {
      // 名前つきの引数・結果（func(a int, b int) int）は、%T（qualified）では書かない（reflect と同じ）
      const pn = !qualified && t.names?.params.some(n => n) ? t.names.params : null;
      const rn = !qualified && t.names?.results.some(n => n) ? t.names.results : null;
      const ps = t.params.map((p, i) => (pn ? `${pn[i]} ` : '') + (t.variadic && i === t.params.length - 1 ? `...${s(p.elem)}` : s(p))).join(', ');
      const rs = t.results.length === 0 ? '' : t.results.length === 1 && !rn ? ` ${s(t.results[0])}` : ` (${t.results.map((r, i) => (rn ? `${rn[i]} ` : '') + s(r)).join(', ')})`;
      return `func(${ps})${rs}`;
    }
    case 'iface':
      if (t === ANY) return qualified ? 'interface {}' : 'any';
      // 制約の型の和だけのインターフェース（[T int | float64] の制約）は、和の書き方で（本物の文面と同じ）
      if (t.terms && !t.methods.length && !t.written) return t.terms.map(tm => (tm.tilde ? '~' : '') + s(tm.type)).join(' | ');
      if (t.written && !qualified) return `interface{${t.written.join('; ')}}`;
      if (qualified) {
        // %T・panic の文面は、本物（reflect）と同じく interface { M(int) string; main.m() }：
        // メソッドは名前の順（大文字が先）、公開でない名前にはパッケージ名を付け、引数の名前は書かない
        if (!t.methods.length) return 'interface {}';
        const ms = [...t.methods].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        return `interface { ${ms.map(m => `${/^[A-Z]/.test(m.name) ? '' : 'main.'}${m.name}${typeString(m.type, true).slice(4)}`).join('; ')} }`;
      }
      return t.methods.length ? `interface{${t.methods.map(m => `${m.name}${typeString(m.type).slice(4)}`).join('; ')}}` : 'interface{}';
    case 'tuple': return `(${t.types.map(s).join(', ')})`;
  }
  return '?';
}

/** 型の決まっていない定数の既定の型（x := 1 の int） */
export function defaultType(t) {
  if (!isUntyped(t)) return t;
  switch (t) {
    case U.int: return T.int;
    case U.rune: return T.rune;
    case U.float: return T.float64;
    case U.string: return T.string;
    case U.bool: return T.bool;
  }
  return t;
}

// ── 整数の幅 ───────────────────────────────────────────────────────────────────

/** 整数の型の範囲（BigInt） */
export function intRange(t) {
  const u = under(t);
  const bits = BigInt(u.bits);
  return u.signed ? [-(1n << (bits - 1n)), (1n << (bits - 1n)) - 1n] : [0n, (1n << bits) - 1n];
}

// ── メソッド・フィールド ────────────────────────────────────────────────────────

/**
 * x.name のフィールドかメソッドを探す（埋め込んだフィールドの中も、浅い順に）。
 * @returns {{ kind: 'field', path: string[], type: GoType } | { kind: 'method', path: string[], method, recvType: GoType, ptrRecv: boolean } | null}
 *   path：たどるフィールドの名前の列（埋め込みの中なら [埋め込んだ型の名前, …]）
 */
export function lookupMember(t, name) {
  let level = [{ type: t, path: [] }];
  const seen = new Set();
  while (level.length) {
    const found = [];
    const next = [];
    for (const { type, path } of level) {
      let base = type;
      if (isPointer(base) && base.kind !== 'named') base = under(base).elem;
      if (seen.has(base)) continue;
      seen.add(base);
      if (base.kind === 'named' && base.methods.has(name)) {
        const m = base.methods.get(name);
        found.push({ kind: 'method', path, method: m, recvType: base, ptrRecv: m.ptrRecv });
      }
      const u = under(base);
      if (u?.kind === 'iface') {
        const m = u.methods.find(x => x.name === name);
        if (m) found.push({ kind: 'imethod', path, method: m, recvType: base });
      }
      if (u?.kind === 'struct') {
        for (const f of u.fields) {
          if (f.name === name) found.push({ kind: 'field', path: [...path, f.name], type: f.type });
          if (f.embedded) next.push({ type: f.type, path: [...path, f.name] });
        }
      }
    }
    if (found.length === 1) return found[0];
    if (found.length > 1) return { kind: 'ambiguous' };
    level = next;
  }
  return null;
}

/**
 * 動的な型 t（インターフェースに入った値の型）のメソッドの集まりの、埋め込んだフィールドから上がってきたメソッド name。
 * 本物の規則：値の型 T には、埋め込んだ値 S の値のレシーバのメソッドだけが上がる。たどる途中にポインタ
 * （t そのもの・埋め込んだ *S）があれば、ポインタのレシーバのメソッドも上がる。同じ深さに 2 つあれば、どれも上がらない。
 * @returns {object|null} lookupMember の結果（kind は 'method' か 'imethod'。path は空でない）
 */
export function promotedMethod(t, name) {
  const m = lookupMember(t, name);
  if (!m?.path?.length || (m.kind !== 'method' && m.kind !== 'imethod')) return null;
  if (m.kind === 'method' && m.ptrRecv && !isPointer(t)) {
    let cur = t, viaPtr = false;
    for (const field of m.path) {
      const ft = under(isPointer(cur) ? under(cur).elem : cur).fields.find(f => f.name === field).type;
      if (isPointer(ft)) viaPtr = true;
      cur = ft;
    }
    if (!viaPtr) return null;
  }
  return m;
}

/** 型 t から、フィールドの名前の列 path をたどった先の型（path が空なら t。埋め込んだ *T の中もたどる） */
export function fieldTypeAt(t, path) {
  let cur = t;
  for (const name of path) {
    let base = cur;
    if (isPointer(base)) base = under(base).elem;
    cur = under(base).fields.find(f => f.name === name).type;
  }
  return cur;
}

/** 型 t（値）のメソッドの集まりが、インターフェース it のメソッドをすべて持つか。足りない名前を返す（足りていれば null） */
export function missingMethod(t, it) {
  const iu = under(it);
  // 本物（types2）と同じく、メソッドを名前の順（書き出しが大文字の名前が先）に調べ、最初に足りない名前を返す
  const key = (m) => (/^[A-Z]/.test(m.name) ? '0' : '1') + m.name;
  for (const m of [...iu.methods].sort((a, b) => (key(a) < key(b) ? -1 : 1))) {
    if (isIface(t)) {
      if (!under(t).methods.some(x => x.name === m.name)) return { name: m.name };
      continue;
    }
    const found = lookupMember(t, m.name);
    // 埋め込んだインターフェースのメソッド（struct { sort.Interface }）も、外の型のメソッドになる
    if (found?.kind === 'imethod' && found.path.length) {
      if (!identical(found.method.type, m.type)) return { name: m.name, wrongType: found.method.type, want: m.type };
      continue;
    }
    if (!found || (found.kind !== 'method')) return { name: m.name };
    // ポインタのレシーバのメソッドは、ポインタの型だけが持つ（*T を埋め込んだ構造体は、値でも持つ）
    if (found.ptrRecv && !isPointer(t) && !isPointer(fieldTypeAt(t, found.path))) return { name: m.name, ptrRecv: true };
    if (!identical(found.method.type, m.type)) return { name: m.name, wrongType: found.method.type, want: m.type };
  }
  return null;
}
