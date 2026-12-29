/**
 * errors.js — Go のエンジンのエラー
 *
 * どのエラーも、日本語の説明（初学者向け）と英語の文面（本物の `go build`・`go run` の文面）を対にして作る
 * （CLAUDE.md「エラーメッセージ」）。英語は messages-en.js に登録し、言語プロファイルの localizeError が引く。
 */
import { registerEnglish } from './messages-en.js';

/** 構文エラー（`@lezer/go` の木の誤り）。go は `syntax error: …` と書く */
export class GoSyntaxError extends Error {
  /**
   * @param {string} message 日本語の説明
   * @param {{line: number, column: number}} loc
   * @param {string} go 本物の go build の文面（`syntax error: ` の後ろ）
   */
  constructor(message, loc, go, { raw = false } = {}) {
    super(`構文エラー（${loc.line}行目）: ${message}`);
    // raw：本物が syntax error: を付けない文面（invalid character U+0040 '@' など。字句の誤り）
    const text = raw ? go : `syntax error: ${go}`;
    registerEnglish(this.message, `Syntax error (line ${loc.line}): ${text}`);
    this.name = 'SyntaxError';
    this.loc = loc;
    this.line = loc.line;
    this.column = loc.column;
    this.go = text;
  }
}

/** まだ対応していない構文・機能 */
export class GoUnsupportedError extends GoSyntaxError {
  constructor(what, loc, whatEn) {
    super(`${what} はまだ対応していません`, loc, `${whatEn} ${/s$/.test(whatEn) ? 'are' : 'is'} not supported yet`);
    this.go = `${whatEn} not supported yet`;
    this.unsupported = true;
  }
}

/** bufio.Scanner の Split に、bufio の 4 つ以外の区切り方の関数を渡した（検査と評価器が使う） */
export const unsupportedSplit = (loc) => new GoUnsupportedError(
  'bufio.Scanner の Split に、bufio.ScanLines・ScanWords・ScanRunes・ScanBytes 以外の関数を渡すこと', loc, 'custom bufio.SplitFunc');

/** bufio.NewScanner・NewReader に、os.Stdin・*strings.Reader 以外の io.Reader を渡した（評価器が使う） */
export const unsupportedReader = (loc) => new GoUnsupportedError(
  'bufio.NewScanner・NewReader に、os.Stdin・strings.NewReader 以外の io.Reader を渡すこと', loc, 'custom io.Reader');

/** fmt.Fprint*・log.New・log.SetOutput に、os.Stdout・os.Stderr・*strings.Builder 以外の io.Writer を渡した（評価器が使う。ADR-016） */
export const unsupportedWriter = (loc) => new GoUnsupportedError(
  'os.Stdout・os.Stderr・*strings.Builder 以外の io.Writer（自分で書いた Write メソッドの型など）に書くこと', loc, 'custom io.Writer');

/** rand.New に、rand.NewSource（v2 は rand.NewPCG）で作っていない Source を渡した（評価器が使う。ADR-014） */
export const unsupportedRandSource = (loc) => new GoUnsupportedError(
  'rand.New に、rand.NewSource・rand.NewPCG 以外の Source（自分で書いた Source など）を渡すこと', loc, 'custom rand.Source');

/** コンパイルエラー（型の検査で見つけたもの）。go は `./main.go:行:桁: 文面` と書く */
export class GoCompileError extends Error {
  constructor(message, loc, go) {
    super(`コンパイルエラー（${loc?.line ?? '?'}行目）: ${message}`);
    registerEnglish(this.message, `Compile error (line ${loc?.line ?? '?'}): ${go}`);
    this.name = 'CompileError';
    this.loc = loc;
    this.line = loc?.line;
    this.go = go;
  }
}

/**
 * 実行時のパニック（本物も `panic: …` と書いて終了コード 2 で止まる）。
 * kind は種類（インタープリター単体の error.type に出す。ADR-012 の決定 3）：
 * - runtime.Error を満たすもの（本物の recover の値が runtime.Error）：'index' | 'slice' | 'nil' | 'div-zero' | 'nil-map' | 'conversion' | 'chan' | 'other'
 * - runtime.Error でない panic（panic(v)・標準ライブラリが投げる panic）：'custom'
 * - recover できないもの：'deadlock' | 'fatal'（fatal error）| 'stack-overflow'
 * go は本物が標準エラーに書く 1 行目（`panic: runtime error: index out of range [5] with length 3`）
 */
export class GoPanic extends Error {
  constructor(kind, message, loc, go) {
    super(`実行時エラー${loc ? `（${loc.line}行目）` : ''}: ${message}`);
    registerEnglish(this.message, `Runtime error${loc ? ` (line ${loc.line})` : ''}: ${go}`);
    this.name = 'RuntimeError';
    this.kind = kind;
    this.loc = loc;
    this.go = go;
    this.value = undefined;   // panic(v) の v（recover が返す）
  }
}

/** os.Exit(n) の呼び出し（プログラムの終わり） */
export class ExitSignal {
  constructor(code) { this.code = code; }
}
