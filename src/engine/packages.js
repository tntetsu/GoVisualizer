/**
 * packages.js — 対応している標準パッケージの関数・定数の型（検査が引く）。動きは builtins.js
 *
 * Phase 0 の範囲：fmt・strings・strconv・math・errors・os・io（EOF）・sort・unicode・bufio の一部。
 * 型は、ふつうの関数の型（funcOf）で書く。fmt の Println などは ...any を受け取る。
 */
import { T, ANY, ERROR, sliceOf, mapOf, funcOf, ifaceOf, named, structOf, pointerTo, chanOf } from './types.js';

const f = (params, results, variadic = false) => funcOf(params, results, variadic);
const anys = sliceOf(ANY);

/** sort.Interface（Len・Less・Swap を持つインターフェース） */
const SORT_INTERFACE = named('sort.Interface', ifaceOf([
  { name: 'Len', type: f([], [T.int]) },
  { name: 'Less', type: f([T.int, T.int], [T.bool]) },
  { name: 'Swap', type: f([T.int, T.int], []) },
]));
const lessFunc = f([T.int, T.int], [T.bool]);

/** パッケージの型に、評価器の中で動くメソッド（native：builtins.js の名前）を足す */
function nativeMethods(t, list, ptrRecv, key = t.name) {
  for (const [name, type] of list) t.methods.set(name, { name, type, ptrRecv, native: `${key}.${name}` });
}
const SORT_METHODS = [['Len', f([], [T.int])], ['Less', f([T.int, T.int], [T.bool])], ['Swap', f([T.int, T.int], [])]];

/** sort.Reverse の返す値（本物は *sort.reverse。sort.Interface を埋め込み、Less だけを差し替える） */
export const SORT_REVERSE = named('sort.reverse', structOf([{ name: 'Interface', type: SORT_INTERFACE, embedded: true }]));
nativeMethods(SORT_REVERSE, [SORT_METHODS[1]], false);
/** sort.IntSlice・sort.StringSlice・sort.Float64Slice（sort.Interface を満たすスライスの型） */
const SORT_SLICES = [['IntSlice', T.int], ['StringSlice', T.string], ['Float64Slice', T.float64]].map(([name, elem]) => {
  const t = named(`sort.${name}`, sliceOf(elem));
  nativeMethods(t, SORT_METHODS, false);
  return [name, { isType: true, type: t }];
});

/** heap.Interface（sort.Interface に Push・Pop を足したインターフェース。ADR-013） */
const HEAP_INTERFACE = named('heap.Interface', ifaceOf([
  { name: 'Len', type: f([], [T.int]) },
  { name: 'Less', type: f([T.int, T.int], [T.bool]) },
  { name: 'Swap', type: f([T.int, T.int], []) },
  { name: 'Push', type: f([ANY], []) },
  { name: 'Pop', type: f([], [ANY]) },
]));

/**
 * container/list（ADR-015）：本物と同じ形の構造体。list.Element は next・prev・list・Value、list.List は番兵の root（値として中にある
 * Element）と len。小文字のフィールドは検査が外から使わせない。メソッドは評価器の中で動く（native。動きは golist.js の写し）。
 * ゼロ値の List のまま使える（最初の Push で番兵をつなぐ。本物の lazyInit）
 */
export const LIST_ELEMENT = named('list.Element');
export const LIST_LIST = named('list.List');
LIST_ELEMENT.underlying = structOf([
  { name: 'next', type: pointerTo(LIST_ELEMENT) }, { name: 'prev', type: pointerTo(LIST_ELEMENT) },
  { name: 'list', type: pointerTo(LIST_LIST) }, { name: 'Value', type: ANY },
]);
LIST_LIST.underlying = structOf([{ name: 'root', type: LIST_ELEMENT }, { name: 'len', type: T.int }]);
const elemPtr = pointerTo(LIST_ELEMENT), listPtr = pointerTo(LIST_LIST);
nativeMethods(LIST_ELEMENT, [['Next', f([], [elemPtr])], ['Prev', f([], [elemPtr])]], true, 'container/list.Element');
nativeMethods(LIST_LIST, [
  ['Init', f([], [listPtr])], ['Len', f([], [T.int])], ['Front', f([], [elemPtr])], ['Back', f([], [elemPtr])],
  ['Remove', f([elemPtr], [ANY])], ['PushFront', f([ANY], [elemPtr])], ['PushBack', f([ANY], [elemPtr])],
  ['InsertBefore', f([ANY, elemPtr], [elemPtr])], ['InsertAfter', f([ANY, elemPtr], [elemPtr])],
  ['MoveToFront', f([elemPtr], [])], ['MoveToBack', f([elemPtr], [])], ['MoveBefore', f([elemPtr, elemPtr], [])], ['MoveAfter', f([elemPtr, elemPtr], [])],
  ['PushBackList', f([listPtr], [])], ['PushFrontList', f([listPtr], [])],
], true, 'container/list.List');
LIST_ELEMENT.stdKey = 'container/list.Element';
LIST_LIST.stdKey = 'container/list.List';

/** fmt.Stringer（String を持つインターフェース） */
const FMT_STRINGER = named('fmt.Stringer', ifaceOf([{ name: 'String', type: f([], [T.string]) }]));

/**
 * bufio.Scanner（中身は見せない）。メソッドは評価器の中で動く（native：builtins.js の名前）。
 * NewScanner の引数は io.Reader。評価器が読めるのは *os.File（os.Stdin）と *strings.Reader（ほかは実行のときに断る）
 */
const bytes = sliceOf(T.uint8);
/** io.Reader（Read を持つインターフェース）。bufio.NewScanner・NewReader が受け取る */
const READ_SIG = f([bytes], [T.int, ERROR]);
export const IO_READER = named('io.Reader', ifaceOf([{ name: 'Read', type: READ_SIG }]));
/** os.File（中身は見せない）。os.Stdin は *os.File。Read は評価器の中で動く（native） */
export const OS_FILE = named('os.File', structOf([]));
nativeMethods(OS_FILE, [['Read', READ_SIG], ['Write', READ_SIG], ['WriteString', f([T.string], [T.int, ERROR])]], true);
/**
 * io.Writer（Write を持つインターフェース）。fmt.Fprint*・log.New・log.SetOutput が受け取る。評価器が書けるのは
 * os.Stdout・os.Stderr（*os.File）と *strings.Builder（ほかは実行のときに断る。ADR-016 の 1）
 */
export const IO_WRITER = named('io.Writer', ifaceOf([{ name: 'Write', type: READ_SIG }]));
/**
 * log.Logger（ADR-016 の 5）：小文字の 3 つのフィールド（接頭辞・旗・出し先）。検査は外から使わせない。メソッドは評価器の中で動く（native）
 */
export const LOG_LOGGER = named('log.Logger', structOf([{ name: 'prefix', type: T.string }, { name: 'flag', type: T.int }, { name: 'out', type: IO_WRITER }]));
const LOG_PRINTS = ['Print', 'Println', 'Fatal', 'Fatalln', 'Panic', 'Panicln'];
const LOG_PRINTFS = ['Printf', 'Fatalf', 'Panicf'];
/** log の関数と *log.Logger のメソッドで同じ形のもの（名前 → 型） */
const logFuncs = () => [
  ...LOG_PRINTS.map(n => [n, f([sliceOf(ANY)], [], true)]),
  ...LOG_PRINTFS.map(n => [n, f([T.string, sliceOf(ANY)], [], true)]),
  ['SetFlags', f([T.int], [])], ['Flags', f([], [T.int])], ['SetPrefix', f([T.string], [])], ['Prefix', f([], [T.string])],
  ['SetOutput', f([IO_WRITER], [])], ['Writer', f([], [IO_WRITER])],
];
nativeMethods(LOG_LOGGER, logFuncs(), true);
/**
 * strings.Reader（本物と同じく、小文字のフィールド s（読む文字列）・i（読んだ位置。バイト）・prevRune（ReadRune の前の位置。ほかは -1）を持つ）。
 * strings.NewReader で作る。ゼロ値は空の文字列を読む。検査は外から s・i・prevRune を使わせない。
 * *strings.Reader は io.Reader なので、bufio.NewScanner(strings.NewReader(s)) で文字列を 1 行ずつ読める
 */
export const STRINGS_READER = named('strings.Reader', structOf([
  { name: 's', type: T.string }, { name: 'i', type: T.int64 }, { name: 'prevRune', type: T.int },
]));
nativeMethods(STRINGS_READER, [
  ['Len', f([], [T.int])], ['Size', f([], [T.int64])], ['Read', READ_SIG],
  ['ReadByte', f([], [T.uint8, ERROR])], ['ReadRune', f([], [T.rune, T.int, ERROR])],
], true);
export const BUFIO_SCANNER = named('bufio.Scanner', structOf([]));
/** bufio.SplitFunc（区切り方の関数）。渡せるのは bufio.ScanLines・ScanWords・ScanRunes・ScanBytes だけ（自分で書いた関数は検査で断る） */
const SPLIT_SIG = f([bytes, T.bool], [T.int, bytes, ERROR]);
const SPLIT_FUNC = named('bufio.SplitFunc', SPLIT_SIG);
nativeMethods(BUFIO_SCANNER, [
  ['Scan', f([], [T.bool])], ['Text', f([], [T.string])], ['Bytes', f([], [bytes])], ['Err', f([], [ERROR])], ['Split', f([SPLIT_FUNC], [])],
], true);
/** bufio.Reader（中身は見せない）。NewReader の引数は、Scanner と同じく io.Reader（os.Stdin か *strings.Reader） */
export const BUFIO_READER = named('bufio.Reader', structOf([]));
nativeMethods(BUFIO_READER, [
  ['ReadString', f([T.uint8], [T.string, ERROR])], ['ReadBytes', f([T.uint8], [bytes, ERROR])], ['ReadLine', f([], [bytes, T.bool, ERROR])],
  ['ReadByte', f([], [T.uint8, ERROR])], ['ReadRune', f([], [T.rune, T.int, ERROR])], ['UnreadByte', f([], [ERROR])], ['UnreadRune', f([], [ERROR])],
], true);

/**
 * strconv.NumError（strconv の Parse の関数が返す error。本物と同じく *strconv.NumError で、Func・Num・Err を持つ）。
 * Error・Unwrap は評価器の中で動く（native）
 */
export const STRCONV_NUMERROR = named('strconv.NumError', structOf([
  { name: 'Func', type: T.string }, { name: 'Num', type: T.string }, { name: 'Err', type: ERROR },
]));
nativeMethods(STRCONV_NUMERROR, [['Error', f([], [T.string])], ['Unwrap', f([], [ERROR])]], true);

/**
 * strings.Builder（本物と同じく、小文字のフィールド addr（写したかを調べるための自分の場所）と buf（書いたバイト）を持つ。
 * 検査は外から addr・buf を使わせない。メソッドは評価器の中で動く（native）。ゼロ値のまま使える
 */
export const STRINGS_BUILDER = named('strings.Builder');
STRINGS_BUILDER.underlying = structOf([{ name: 'addr', type: pointerTo(STRINGS_BUILDER) }, { name: 'buf', type: bytes }]);
nativeMethods(STRINGS_BUILDER, [
  ['WriteString', f([T.string], [T.int, ERROR])], ['WriteByte', f([T.uint8], [ERROR])], ['WriteRune', f([T.rune], [T.int, ERROR])],
  ['Write', f([bytes], [T.int, ERROR])], ['String', f([], [T.string])], ['Len', f([], [T.int])], ['Cap', f([], [T.int])],
  ['Reset', f([], [])], ['Grow', f([T.int], [])],
], true);

/**
 * sync.WaitGroup・sync.Mutex（ADR-009 の 2）。中身は本物と同じ形の小文字のフィールド（検査は外から使わせない）：
 * WaitGroup の state は「数（上位 32 ビット）・待っている数（下位 32 ビット）」、Mutex の state は「ロック中（1）・起こした相手がいる（2）・待っている数 × 8」。
 * メソッドは評価器の中で動く（native。待つものがあるので interpreter.js の syncCall）。ゼロ値のまま使える
 */
export const SYNC_WAITGROUP = named('sync.WaitGroup', structOf([{ name: 'state', type: T.uint64 }, { name: 'sema', type: T.uint32 }]));
nativeMethods(SYNC_WAITGROUP, [['Add', f([T.int], [])], ['Done', f([], [])], ['Wait', f([], [])], ['Go', f([f([], [])], [])]], true);
export const SYNC_MUTEX = named('sync.Mutex', structOf([{ name: 'state', type: T.int32 }, { name: 'sema', type: T.uint32 }]));
nativeMethods(SYNC_MUTEX, [['Lock', f([], [])], ['Unlock', f([], [])]], true);

/**
 * time（ADR-009 の 2。仮の時計）：time.Duration（int64 のナノ秒。String などのメソッドは評価器の中で動く）、
 * time.Time（time.After が送る値。中身は仮の時計の時刻だけ。time.Now などはまだ）
 */
/**
 * math/rand・math/rand/v2（ADR-014）：中身（乱数の状態）を見せない箱。動きは builtins.js と gorand.js。
 * v1 と v2 は同じ名前 rand.Rand なので、native の名前はパッケージのパスで分ける（math/rand.Rand.Int・math/rand/v2.Rand.Int）
 */
const RAND_INTFN = (name, t) => [name, f([], [t])];
const RAND_NFN = (name, t) => [name, f([t], [t])];
const SHUFFLE_SIG = f([T.int, f([T.int, T.int], [])], []);
const RAND_V1_METHODS = [
  RAND_INTFN('Int63', T.int64), RAND_INTFN('Uint32', T.uint32), RAND_INTFN('Uint64', T.uint64), RAND_INTFN('Int31', T.int32), RAND_INTFN('Int', T.int),
  RAND_NFN('Int63n', T.int64), RAND_NFN('Int31n', T.int32), RAND_NFN('Intn', T.int),
  RAND_INTFN('Float64', T.float64), RAND_INTFN('Float32', T.float32), ['Perm', f([T.int], [sliceOf(T.int)])], ['Shuffle', SHUFFLE_SIG],
];
export const RAND_SOURCE = named('rand.Source', ifaceOf([{ name: 'Int63', type: f([], [T.int64]) }, { name: 'Seed', type: f([T.int64], []) }]));
/** rand.NewSource の返す値の中身（本物は *rand.rngSource） */
export const RAND_RNGSOURCE = named('rand.rngSource', structOf([]));
nativeMethods(RAND_RNGSOURCE, [['Int63', f([], [T.int64])], ['Seed', f([T.int64], [])], ['Uint64', f([], [T.uint64])]], true, 'math/rand.rngSource');
export const RAND_RAND = named('rand.Rand', structOf([]));
nativeMethods(RAND_RAND, [['Seed', f([T.int64], [])], ...RAND_V1_METHODS], true, 'math/rand.Rand');
const RAND_V2_METHODS = [
  RAND_INTFN('Int64', T.int64), RAND_INTFN('Uint32', T.uint32), RAND_INTFN('Uint64', T.uint64), RAND_INTFN('Int32', T.int32), RAND_INTFN('Int', T.int),
  RAND_INTFN('Uint', T.uint), RAND_NFN('Int64N', T.int64), RAND_NFN('Uint64N', T.uint64), RAND_NFN('Int32N', T.int32), RAND_NFN('Uint32N', T.uint32),
  RAND_NFN('IntN', T.int), RAND_NFN('UintN', T.uint),
  RAND_INTFN('Float64', T.float64), RAND_INTFN('Float32', T.float32), ['Perm', f([T.int], [sliceOf(T.int)])], ['Shuffle', SHUFFLE_SIG],
];
export const RAND_V2_SOURCE = named('rand.Source', ifaceOf([{ name: 'Uint64', type: f([], [T.uint64]) }]));
export const RAND_V2_PCG = named('rand.PCG', structOf([]));
nativeMethods(RAND_V2_PCG, [['Seed', f([T.uint64, T.uint64], [])], ['Uint64', f([], [T.uint64])]], true, 'math/rand/v2.PCG');
export const RAND_V2_RAND = named('rand.Rand', structOf([]));
nativeMethods(RAND_V2_RAND, RAND_V2_METHODS, true, 'math/rand/v2.Rand');
// 本物の名前の一覧（std-names.js の STD_METHODS）を引く名前
RAND_RAND.stdKey = 'math/rand.Rand';
RAND_V2_RAND.stdKey = 'math/rand/v2.Rand';
RAND_V2_PCG.stdKey = 'math/rand/v2.PCG';
/** パッケージの関数（種を決めない。本物の globalRand のメソッドと同じ形） */
const randFuncs = (list) => Object.fromEntries(list.map(([name, type]) => [name, { type }]));

export const TIME_DURATION = named('time.Duration', T.int64);
nativeMethods(TIME_DURATION, [
  ['String', f([], [T.string])], ['Seconds', f([], [T.float64])], ['Minutes', f([], [T.float64])], ['Hours', f([], [T.float64])],
  ['Milliseconds', f([], [T.int64])], ['Microseconds', f([], [T.int64])], ['Nanoseconds', f([], [T.int64])],
], false);
/** time.Location（Time の loc の指す先。中身は見せない。地域の時刻は扱わない） */
export const TIME_LOCATION = named('time.Location', structOf([]));
/**
 * time.Time：中身は本物と同じ形の 3 つのフィールド（wall・ext・loc）。エンジンは ext に仮の時計の時刻（ナノ秒）だけを入れる。
 * String は fmt が呼ぶ（ゼロ値は 0001-01-01 00:00:00 +0000 UTC。XR-071）
 */
export const TIME_TIME = named('time.Time', structOf([{ name: 'wall', type: T.uint64 }, { name: 'ext', type: T.int64 }, { name: 'loc', type: pointerTo(TIME_LOCATION) }]));
nativeMethods(TIME_TIME, [['String', f([], [T.string])], ['IsZero', f([], [T.bool])]], false);
const dur = (value) => ({ const: true, kind: 'int', type: TIME_DURATION, value });

/** パッケージ → 名前 → { type }（関数）か { const, type, value }（定数）か { isType, type }（型）か { pkgVar, type }（変数） */
/** cmp.Ordered：大小を比べられる型の集まり（型パラメータの制約にだけ書ける。ADR-007） */
export const CMP_ORDERED = named('cmp.Ordered', Object.assign(ifaceOf([]), {
  terms: ['int', 'int8', 'int16', 'int32', 'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr', 'float32', 'float64', 'string']
    .map(n => ({ tilde: true, type: T[n] })),
}));

/** math/rand/v2 の N の制約（本物は rand.intType。整数の型の集まり。ADR-014） */
export const RAND_INTTYPE = named('rand.intType', Object.assign(ifaceOf([]), {
  terms: ['int', 'int8', 'int16', 'int32', 'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr'].map(n => ({ tilde: true, type: T[n] })),
}));

/**
 * 総称関数（cmp・slices。ADR-007）：generic は型パラメータの形（'T'：引数の型そのもの・'S'：最初の引数のスライスの型 S と要素の型 E）、
 * constraint は E（T）の制約（ordered・comparable・any）、sig は決まった型から呼び出しの型を作る（検査の pkgGenericCall）。
 * want は本物の引数の型の書き方の並び（['S', 'int', '...E']。型の推論と、引数の数のエラーの文面に使う。検査の inferSlice）。
 * at は本物の宣言の場所（cannot infer の文面に出る。S の列は 'func 名前[' の次、E はその 8 文字あと）
 */
const gen = (generic, constraint, sig, at = null, want = null) => ({ generic, constraint, sig, at, want });
/** 比べる関数の型 func(a, b E) int（本物の宣言の引数の名前も。エラーの文面に出る） */
const cmpFunc = (e) => funcOf([e, e], [T.int], false, { params: ['a', 'b'], results: [] });
const CMP_FUNC = 'func(a E, b E) int';
export const PACKAGES = {
  cmp: {
    Ordered: { isType: true, type: CMP_ORDERED },
    Compare: gen('T', 'ordered', (t) => f([t, t], [T.int])),
    Less: gen('T', 'ordered', (t) => f([t, t], [T.bool])),
  },
  slices: {
    Sort: gen('S', 'ordered', (s) => f([s], []), 'sort.go:16'),
    SortFunc: gen('S', 'any', (s, e) => f([s, cmpFunc(e)], []), 'sort.go:30', ['S', CMP_FUNC]),
    Contains: gen('S', 'comparable', (s, e) => f([s, e], [T.bool]), 'slices.go:117', ['S', 'E']),
    Index: gen('S', 'comparable', (s, e) => f([s, e], [T.int]), 'slices.go:96', ['S', 'E']),
    Max: gen('S', 'ordered', (s, e) => f([s], [e]), 'sort.go:95'),
    Min: gen('S', 'ordered', (s, e) => f([s], [e]), 'sort.go:65'),
    Reverse: gen('S', 'any', (s) => f([s], []), 'slices.go:483'),
    Equal: gen('S', 'comparable', (s) => f([s, s], [T.bool]), 'slices.go:20', ['S', 'S']),
    Clone: gen('S', 'any', (s) => f([s], [s]), 'slices.go:355', ['S']),
    BinarySearch: gen('S', 'ordered', (s, e) => f([s, e], [T.int, T.bool]), 'sort.go:126', ['S', 'E']),
    // 条件で探す・挿入と削除・重複を除く・つなぐ・比べる関数で最大と最小（interpreter.js の slicesStd）
    IndexFunc: gen('S', 'any', (s, e) => f([s, f([e], [T.bool])], [T.int]), 'slices.go:107', ['S', 'func(E) bool']),
    ContainsFunc: gen('S', 'any', (s, e) => f([s, f([e], [T.bool])], [T.bool]), 'slices.go:124', ['S', 'func(E) bool']),
    Insert: gen('S', 'any', (s, e) => f([s, T.int, sliceOf(e)], [s], true), 'slices.go:136', ['S', 'int', '...E']),
    Delete: gen('S', 'any', (s) => f([s, T.int, T.int], [s]), 'slices.go:224', ['S', 'int', 'int']),
    DeleteFunc: gen('S', 'any', (s, e) => f([s, f([e], [T.bool])], [s]), 'slices.go:241', ['S', 'func(E) bool']),
    Compact: gen('S', 'comparable', (s) => f([s], [s]), 'slices.go:371', ['S']),
    Concat: gen('S', 'any', (s) => f([sliceOf(s)], [s], true), 'slices.go:491', ['...S']),
    MaxFunc: gen('S', 'any', (s, e) => f([s, cmpFunc(e)], [e]), 'sort.go:109', ['S', CMP_FUNC]),
    MinFunc: gen('S', 'any', (s, e) => f([s, cmpFunc(e)], [e]), 'sort.go:79', ['S', CMP_FUNC]),
    // イテレーター（ADR-010 の 3。P8-006）：I(名前, 型引数) は iter.Seq[E]・iter.Seq2[int, E] の実体（検査の pkgTypeInst）
    All: gen('S', 'any', (s, e, I) => f([s], [I('Seq2', [T.int, e])]), 'iter.go:16'),
    Values: gen('S', 'any', (s, e, I) => f([s], [I('Seq', [e])]), 'iter.go:28'),
    Backward: gen('S', 'any', (s, e, I) => f([s], [I('Seq2', [T.int, e])]), 'iter.go:40'),
    AppendSeq: gen('S', 'any', (s, e, I) => f([s, I('Seq', [e])], [s]), 'iter.go:52'),
    // 引数の iter.Seq[E] から E を読む（Sorted は E が cmp.Ordered）
    Collect: gen('Seq', 'any', (seq, vs) => f([seq], [sliceOf(vs[0])])),
    Sorted: gen('Seq', 'ordered', (seq, vs) => f([seq], [sliceOf(vs[0])])),
  },
  // maps（ADR-010 の 3。P8-006）：'M' は最初の引数の map の型 M と、キー・値の型 K・V。constraint は V の制約（Equal）。
  // at は本物の宣言の場所と、map の型の型パラメータの名前（map でない引数・nil のエラーの文面。P8-008）
  maps: {
    Keys: gen('M', 'any', (m, k, v, I) => f([m], [I('Seq', [k])]), 'iter.go:25:Map'),
    Values: gen('M', 'any', (m, k, v, I) => f([m], [I('Seq', [v])]), 'iter.go:38:Map'),
    All: gen('M', 'any', (m, k, v, I) => f([m], [I('Seq2', [k, v])]), 'iter.go:12:Map'),
    Insert: gen('M', 'any', (m, k, v, I) => f([m, I('Seq2', [k, v])], []), 'iter.go:50:Map'),
    Clone: gen('M', 'any', (m) => f([m], [m]), 'maps.go:50:M'),
    Copy: gen('M', 'any', (m) => f([m, m], []), 'maps.go:62:M1'),
    DeleteFunc: gen('M', 'any', (m, k, v) => f([m, f([k, v], [T.bool])], []), 'maps.go:69:M'),
    Equal: gen('M', 'comparable', (m) => f([m, m], [T.bool]), 'maps.go:17:M1'),
    // 引数の iter.Seq2[K, V] から K・V を読む（K は comparable）
    Collect: gen('Seq2', 'key', (seq, vs) => f([seq], [mapOf(vs[0], vs[1])])),
  },
  // iter.Pull・Pull2（ADR-010 の 2）：Seq は引数 seq の型と yield の引数の型（V。Pull2 は K, V）から呼び出しの型を作る（検査の pkgGenericCall）
  iter: {
    Pull: gen('Seq', 'any', (seq, vs) => f([seq], [f([], [...vs, T.bool]), f([], [])])),
    Pull2: gen('Seq2', 'any', (seq, vs) => f([seq], [f([], [...vs, T.bool]), f([], [])])),
    // 型 Seq[V]・Seq2[K, V]（P8-005）：make は型引数から中身の型 func(yield func(V) bool) を作る（検査の pkgGenericType）
    Seq: { genericType: { decl: 'V any', tparams: ['V'], make: (vs) => f([f(vs, [T.bool])], []) } },
    Seq2: { genericType: { decl: 'K, V any', tparams: ['K', 'V'], make: (vs) => f([f(vs, [T.bool])], []) } },
  },
  fmt: {
    Println: { type: f([anys], [T.int, ERROR], true) },
    Print: { type: f([anys], [T.int, ERROR], true) },
    Printf: { type: f([T.string, anys], [T.int, ERROR], true) },
    Sprintf: { type: f([T.string, anys], [T.string], true) },
    Sprint: { type: f([anys], [T.string], true) },
    Sprintln: { type: f([anys], [T.string], true) },
    Errorf: { type: f([T.string, anys], [ERROR], true) },
    Fprintln: { type: f([IO_WRITER, anys], [T.int, ERROR], true) },
    Fprint: { type: f([IO_WRITER, anys], [T.int, ERROR], true) },
    Fprintf: { type: f([IO_WRITER, T.string, anys], [T.int, ERROR], true) },
    Scan: { type: f([anys], [T.int, ERROR], true) },
    Scanln: { type: f([anys], [T.int, ERROR], true) },
    Stringer: { isType: true, type: FMT_STRINGER },
  },
  strings: {
    Builder: { isType: true, type: STRINGS_BUILDER },
    Reader: { isType: true, type: STRINGS_READER },
    NewReader: { type: f([T.string], [pointerTo(STRINGS_READER)]) },
    Contains: { type: f([T.string, T.string], [T.bool]) },
    HasPrefix: { type: f([T.string, T.string], [T.bool]) },
    HasSuffix: { type: f([T.string, T.string], [T.bool]) },
    Index: { type: f([T.string, T.string], [T.int]) },
    Count: { type: f([T.string, T.string], [T.int]) },
    ToUpper: { type: f([T.string], [T.string]) },
    ToLower: { type: f([T.string], [T.string]) },
    TrimSpace: { type: f([T.string], [T.string]) },
    Repeat: { type: f([T.string, T.int], [T.string]) },
    Replace: { type: f([T.string, T.string, T.string, T.int], [T.string]) },
    ReplaceAll: { type: f([T.string, T.string, T.string], [T.string]) },
    Split: { type: f([T.string, T.string], [sliceOf(T.string)]) },
    Fields: { type: f([T.string], [sliceOf(T.string)]) },
    Join: { type: f([sliceOf(T.string), T.string], [T.string]) },
    LastIndex: { type: f([T.string, T.string], [T.int]) },
    TrimPrefix: { type: f([T.string, T.string], [T.string]) },
    TrimSuffix: { type: f([T.string, T.string], [T.string]) },
    Trim: { type: f([T.string, T.string], [T.string]) },
    TrimLeft: { type: f([T.string, T.string], [T.string]) },
    TrimRight: { type: f([T.string, T.string], [T.string]) },
    SplitN: { type: f([T.string, T.string, T.int], [sliceOf(T.string)]) },
    EqualFold: { type: f([T.string, T.string], [T.bool]) },
    IndexByte: { type: f([T.string, T.byte], [T.int]) },
    ContainsRune: { type: f([T.string, T.rune], [T.bool]) },
    Title: { type: f([T.string], [T.string]) },
  },
  strconv: {
    Itoa: { type: f([T.int], [T.string]) },
    Atoi: { type: f([T.string], [T.int, ERROR]) },
    ParseInt: { type: f([T.string, T.int, T.int], [T.int64, ERROR]) },
    ParseFloat: { type: f([T.string, T.int], [T.float64, ERROR]) },
    ParseBool: { type: f([T.string], [T.bool, ERROR]) },
    FormatInt: { type: f([T.int64, T.int], [T.string]) },
    FormatFloat: { type: f([T.float64, T.byte, T.int, T.int], [T.string]) },
    Quote: { type: f([T.string], [T.string]) },
    NumError: { isType: true, type: STRCONV_NUMERROR },
    ErrSyntax: { pkgVar: true, type: ERROR },
    ErrRange: { pkgVar: true, type: ERROR },
  },
  math: {
    Sqrt: { type: f([T.float64], [T.float64]) },
    Pow: { type: f([T.float64, T.float64], [T.float64]) },
    Abs: { type: f([T.float64], [T.float64]) },
    Floor: { type: f([T.float64], [T.float64]) },
    Ceil: { type: f([T.float64], [T.float64]) },
    Round: { type: f([T.float64], [T.float64]) },
    Trunc: { type: f([T.float64], [T.float64]) },
    Max: { type: f([T.float64, T.float64], [T.float64]) },
    Min: { type: f([T.float64, T.float64], [T.float64]) },
    Mod: { type: f([T.float64, T.float64], [T.float64]) },
    Log: { type: f([T.float64], [T.float64]) },
    Sin: { type: f([T.float64], [T.float64]) },
    Cos: { type: f([T.float64], [T.float64]) },
    Hypot: { type: f([T.float64, T.float64], [T.float64]) },
    Inf: { type: f([T.int], [T.float64]) },
    IsNaN: { type: f([T.float64], [T.bool]) },
    NaN: { type: f([], [T.float64]) },
    Pi: { const: true, kind: 'float', value: '3.14159265358979323846264338327950288419716939937510582097494459' },
    E: { const: true, kind: 'float', value: '2.71828182845904523536028747135266249775724709369995957496696763' },
    MaxInt: { const: true, kind: 'int', value: (1n << 63n) - 1n },
    MinInt: { const: true, kind: 'int', value: -(1n << 63n) },
    MaxInt64: { const: true, kind: 'int', value: (1n << 63n) - 1n },
    MinInt64: { const: true, kind: 'int', value: -(1n << 63n) },
    MaxInt32: { const: true, kind: 'int', value: (1n << 31n) - 1n },
    MinInt32: { const: true, kind: 'int', value: -(1n << 31n) },
    MaxInt8: { const: true, kind: 'int', value: 127n },
    MaxUint8: { const: true, kind: 'int', value: 255n },
  },
  errors: {
    New: { type: f([T.string], [ERROR]) },
    Is: { type: f([ERROR, ERROR], [T.bool]) },
    Unwrap: { type: f([ERROR], [ERROR]) },
    As: { type: f([ERROR, ANY], [T.bool]) },
    Join: { type: f([sliceOf(ERROR)], [ERROR], true) },
  },
  sync: {
    WaitGroup: { isType: true, type: SYNC_WAITGROUP },
    Mutex: { isType: true, type: SYNC_MUTEX },
  },
  runtime: {
    Gosched: { type: f([], []) },
    NumGoroutine: { type: f([], [T.int]) },
  },
  time: {
    Duration: { isType: true, type: TIME_DURATION },
    Time: { isType: true, type: TIME_TIME },
    Sleep: { type: f([TIME_DURATION], []) },
    After: { type: f([TIME_DURATION], [chanOf(TIME_TIME, 'recv')]) },
    Nanosecond: dur(1n),
    Microsecond: dur(1000n),
    Millisecond: dur(1000000n),
    Second: dur(1000000000n),
    Minute: dur(60000000000n),
    Hour: dur(3600000000000n),
  },
  os: {
    Exit: { type: f([T.int], []) },
    File: { isType: true, type: OS_FILE },
    Stdin: { pkgVar: true, type: pointerTo(OS_FILE) },
    Stdout: { pkgVar: true, type: pointerTo(OS_FILE) },
    Stderr: { pkgVar: true, type: pointerTo(OS_FILE) },
  },
  // log（ADR-016）：書式は本物の log.go の写し。日付と時刻は仮の時計
  log: {
    Logger: { isType: true, type: LOG_LOGGER },
    New: { type: f([IO_WRITER, T.string, T.int], [pointerTo(LOG_LOGGER)]) },
    Default: { type: f([], [pointerTo(LOG_LOGGER)]) },
    ...Object.fromEntries(logFuncs().map(([name, type]) => [name, { type }])),
    Ldate: { const: true, kind: 'int', value: 1n },
    Ltime: { const: true, kind: 'int', value: 2n },
    Lmicroseconds: { const: true, kind: 'int', value: 4n },
    Llongfile: { const: true, kind: 'int', value: 8n },
    Lshortfile: { const: true, kind: 'int', value: 16n },
    LUTC: { const: true, kind: 'int', value: 32n },
    Lmsgprefix: { const: true, kind: 'int', value: 64n },
    LstdFlags: { const: true, kind: 'int', value: 3n },
  },
  bufio: {
    NewScanner: { type: f([IO_READER], [pointerTo(BUFIO_SCANNER)]) },
    Scanner: { isType: true, type: BUFIO_SCANNER },
    NewReader: { type: f([IO_READER], [pointerTo(BUFIO_READER)]) },
    Reader: { isType: true, type: BUFIO_READER },
    ErrInvalidUnreadByte: { pkgVar: true, type: ERROR },
    ErrInvalidUnreadRune: { pkgVar: true, type: ERROR },
    SplitFunc: { isType: true, type: SPLIT_FUNC },
    ScanLines: { type: SPLIT_SIG },
    ScanWords: { type: SPLIT_SIG },
    ScanRunes: { type: SPLIT_SIG },
    ScanBytes: { type: SPLIT_SIG },
  },
  io: {
    EOF: { pkgVar: true, type: ERROR },
    Reader: { isType: true, type: IO_READER },
    Writer: { isType: true, type: IO_WRITER },
  },
  'math/rand': {
    Source: { isType: true, type: RAND_SOURCE },
    Rand: { isType: true, type: RAND_RAND },
    New: { type: f([RAND_SOURCE], [pointerTo(RAND_RAND)]) },
    NewSource: { type: f([T.int64], [RAND_SOURCE]) },
    Seed: { type: f([T.int64], []) },
    ...randFuncs(RAND_V1_METHODS),
  },
  'math/rand/v2': {
    Source: { isType: true, type: RAND_V2_SOURCE },
    Rand: { isType: true, type: RAND_V2_RAND },
    PCG: { isType: true, type: RAND_V2_PCG },
    New: { type: f([RAND_V2_SOURCE], [pointerTo(RAND_V2_RAND)]) },
    NewPCG: { type: f([T.uint64, T.uint64], [pointerTo(RAND_V2_PCG)]) },
    N: gen('T', 'integer', (t) => f([t], [t])),
    ...randFuncs(RAND_V2_METHODS),
  },
  sort: {
    Ints: { type: f([sliceOf(T.int)], []) },
    Strings: { type: f([sliceOf(T.string)], []) },
    Float64s: { type: f([sliceOf(T.float64)], []) },
    Slice: { type: f([ANY, lessFunc], []) },
    SliceStable: { type: f([ANY, lessFunc], []) },
    Sort: { type: f([SORT_INTERFACE], []) },
    Stable: { type: f([SORT_INTERFACE], []) },
    IsSorted: { type: f([SORT_INTERFACE], [T.bool]) },
    Reverse: { type: f([SORT_INTERFACE], [SORT_INTERFACE]) },
    Interface: { isType: true, type: SORT_INTERFACE },
    ...Object.fromEntries(SORT_SLICES),
  },
  // container/heap（ADR-013）：並べ方は goheap.js（本物の写し）
  'container/heap': {
    Interface: { isType: true, type: HEAP_INTERFACE },
    Init: { type: f([HEAP_INTERFACE], []) },
    Push: { type: f([HEAP_INTERFACE, ANY], []) },
    Pop: { type: f([HEAP_INTERFACE], [ANY]) },
    Remove: { type: f([HEAP_INTERFACE, T.int], [ANY]) },
    Fix: { type: f([HEAP_INTERFACE, T.int], []) },
  },
  // container/list（ADR-015）：動きは golist.js（本物の写し）。container/ring は扱わない
  'container/list': {
    Element: { isType: true, type: LIST_ELEMENT },
    List: { isType: true, type: LIST_LIST },
    New: { type: f([], [listPtr]) },
  },
  unicode: {
    IsUpper: { type: f([T.rune], [T.bool]) },
    IsLower: { type: f([T.rune], [T.bool]) },
    IsLetter: { type: f([T.rune], [T.bool]) },
    IsDigit: { type: f([T.rune], [T.bool]) },
    IsSpace: { type: f([T.rune], [T.bool]) },
    ToUpper: { type: f([T.rune], [T.rune]) },
    ToLower: { type: f([T.rune], [T.rune]) },
  },
};
