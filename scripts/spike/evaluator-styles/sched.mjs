/**
 * sched.mjs — ゴルーチンの決まった順序の切り替え（ラウンドロビン）。B1・B2・C が共有する
 *
 * 各ゴルーチンは resume() を持ち、止まった理由を返す：'tick'（文に入った。次のゴルーチンへ）・'block'（チャネルで待つ）・
 * 'input'（入力を待つ。実行の全体を止めて利用者に返す）・'done'（終わった）。
 * main が終わればプログラムが終わる（ほかのゴルーチンは捨てる。Go と同じ）。全員が待っていて進まなければデッドロック。
 */
import { Deadlock } from './common.mjs';

export function scheduler(w) {
  const gs = [];
  let cur = 0;
  const api = {
    spawn(resume) { gs.push({ id: gs.length, resume }); },
    /** 止まるまで動かす：{ status: 'done' } か { status: 'input' }（入力を足してから run() を呼び直すと続きから動く） */
    run() {
      let blocked = 0, lastProgress = w.progress;
      for (;;) {
        const live = gs.filter(g => !g.done);
        if (gs[0].done) return { status: 'done' };
        const g = gs[cur % gs.length];
        if (g.done) { cur++; continue; }
        const r = g.resume();
        if (r === 'input') return { status: 'input' };
        if (r === 'done') { g.done = true; if (g.id === 0) return { status: 'done' }; cur++; continue; }
        if (r === 'block') {
          if (w.progress !== lastProgress) { lastProgress = w.progress; blocked = 0; }
          if (++blocked > live.length * 2) throw new Deadlock();
        } else blocked = 0;
        cur++;
      }
    },
  };
  return api;
}
