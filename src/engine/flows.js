/**
 * flows.js — Go の記録器：実行の流れ（ゴルーチン・iter.Pull のコルーチン）に、チャネルの受け渡しとデータ競合の候補を足す（ADR-008・ADR-009・ADR-010）
 *
 * 流れの記録（流れごとのコールスタック・フレームの環境の入れ替え、各イベントの flow・flows、next() でつなげる・yield で切り離す）は、
 * 共通コアの FlowRecorder（JSInterpreter の ADR-020。台帳 XR-026）。
 * 書き込みの追跡（外側のフレームの写しを前のイベントと共有して、記録の時間を再帰の深さの 2 乗にしない）は、その親の
 * TrackingRecorder（JSInterpreter の ADR-019。台帳 XR-030。仕組みと評価器の約束は docs/write-tracking-core-plan.md）。
 * Go の評価器の約束：見えている物（配列・構造体・map など）の中身を書き換えたら noteHeapWrite() を呼ぶ（values.js・interpreter.js・builtins.js）。
 * スコープの bindings は TrackedMap（interpreter.js の GoScope）。守れているかは、追跡あり・なしのトレースを全プログラムで比べるテスト（tests/engine.test.js）。
 *
 * スケジューラー（trampoline.js）が、流れを足す（addFlow）・状態が変わった（updateFlow）・切り替える（switchFlow。
 * ゴルーチンは how なし、iter.Pull のコルーチンは 'next'／'yield'）を呼ぶ。ここでは、各イベントに comm・races を足す。
 */
import { FlowRecorder } from 'js-interpreter/core';

export class GoRecorder extends FlowRecorder {
  /**
   * チャネルの受信：受け取った値を送った流れと時点（{ flow, step }）。次のイベント（受け手の流れ）の comm に入れる
   * （ライフタイムのビューが、送信から受信へ矢印を引く。台帳 XR-027）
   */
  #comm = null;
  noteComm(from) { this.#comm = { flow: from.flow, step: from.step }; }

  /** データ競合の候補（ADR-009 の 3。race.js）。次のイベントの races に入れる */
  #races = null;
  noteRace(r) { (this.#races ??= []).push(Object.freeze(r)); }

  eventExtras() {
    const extras = super.eventExtras();
    if (!extras.flows) { this.#comm = null; return extras; }
    const races = this.#races;
    this.#races = null;
    const comm = this.#comm;
    this.#comm = null;
    return { ...extras, ...(races ? { races } : {}), ...(comm ? { comm } : {}) };
  }
}
