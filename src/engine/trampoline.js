/**
 * trampoline.js — 評価器の駆動役（トランポリン。ADR-005）
 *
 * 評価器の関数（interpreter.js の evaluate など）はジェネレーター関数で、子の評価を `yield 子のジェネレーター` で駆動役に渡す。
 * 駆動役は、ジェネレーターのスタックを JS の配列で持つので、Go の再帰が深くなっても JS のスタックは深くならない
 * （再帰の深さの上限はメモリだけ）。
 *
 * 止まる所（ジェネレーターが文字列を yield する）：
 * - 'tick'  … 文に入った所。Phase 5 のゴルーチンの切り替えの単位。今は何もせずに続ける
 * - 'block' … チャネルで待つ（Phase 5）
 * - 'input' … 入力を待つ（画面のライブ実行。今は入力欄の内容を先に読むので出てこない）
 *
 * 記録は共通コアの Recorder の enter()・exit()（子の評価を yield ではさむ）。変わっていない写しは前のイベントと共有する
 * （共通コアの ADR-018。GoVisualizer で作って確かめ、共通コアへ移した。台帳 XR-016）
 */

export const TICK = 'tick';

/**
 * ジェネレーター gen を最後まで動かして、戻り値を返す。子のジェネレーターが投げた例外は、親のジェネレーターの中へ投げ直す
 * （親の try・catch・finally が普通の関数の呼び出しと同じに働く）。
 * 組み込みの側から利用者の関数を呼び戻す所（fmt が String() を呼ぶ）も、これで入れ子に回す（ADR-005 の決定の 4）
 * @param {Generator} gen
 */
export function drive(gen) {
  const stack = [gen];
  let val, err, hasErr = false;
  for (;;) {
    const top = stack[stack.length - 1];
    let r;
    try {
      if (hasErr) { hasErr = false; r = top.throw(err); err = undefined; }
      else r = top.next(val);
    } catch (e) {
      stack.pop();
      if (!stack.length) throw e;
      hasErr = true; err = e; val = undefined;
      continue;
    }
    if (r.done) {
      stack.pop();
      if (!stack.length) return r.value;
      val = r.value;
      continue;
    }
    val = undefined;
    // 止まる所（'tick' など）：Phase 5 まではそのまま続ける
    if (typeof r.value === 'string') continue;
    stack.push(r.value);
  }
}
