/**
 * flows.js — Go の記録器：実行の流れ（ゴルーチン・iter.Pull のコルーチン）を記録する（ADR-008・ADR-009・ADR-010）
 *
 * 書き込みの追跡（外側のフレームの写しを前のイベントと共有して、記録の時間を再帰の深さの 2 乗にしない）は、共通コアの
 * TrackingRecorder（JSInterpreter の ADR-019。台帳 XR-030。仕組みと評価器の約束は docs/write-tracking-core-plan.md）。
 * Go の評価器の約束：見えている物（配列・構造体・map など）の中身を書き換えたら noteHeapWrite() を呼ぶ（values.js・interpreter.js・builtins.js）。
 * スコープの bindings は TrackedMap（interpreter.js の GoScope）。守れているかは、追跡あり・なしのトレースを全プログラムで比べるテスト（tests/engine.test.js）。
 *
 * ここでは、流れごとのコールスタック・フレームの環境を入れ替え、各イベントに flow・flows・races を足す。
 */
import { TrackingRecorder } from 'js-interpreter/core';

export class GoRecorder extends TrackingRecorder {
  // ── 実行の流れ（ADR-008。ゴルーチン） ──
  // 流れごとに、コールスタック・フレームの環境・呼び出した地点の環境・今の環境の組を持ち、切り替えるときに入れ替える。
  // 流れが 2 つ以上になってから、各イベントに flow（動いている流れの番号）と flows（全部の流れ）を足す。
  // 動いていない流れは、状態・止まっている行・コールスタック（関数の名前と引数）だけを持つ（変数は、その流れが動くときに見せる）
  /** @type {Map<number, { g: object, saved: object|null, frozen: object[]|null, loc: object|null }>|null} */
  #flows = null;
  #curFlow = null;
  #flowList = null;

  /** 流れを足す（スケジューラーが呼ぶ。最初の 1 つは main） */
  addFlow(g) {
    if (!this.#flows) this.#flows = new Map();
    const first = this.#flows.size === 0;
    this.#flows.set(g.id, { g, saved: first ? null : { callStack: [], frameEnvStack: [], callSiteEnvs: [], curEnv: null }, frozen: first ? null : [], loc: g.createdAt ?? null });
    this.#flowList = null;
  }

  /** 流れの状態が変わった（待ちが解けた・終わった） */
  updateFlow() { this.#flowList = null; }

  /**
   * 動く流れを next に切り替える（prev は今まで動いていた流れ）。
   * how（ADR-010 の 2。iter.Pull のコルーチン）：
   * - 'next'：next はジェネレーター。そのフレームを、prev（next() を呼んだ流れ）のスタックの上につなげる（本物のデバッガーと同じ見え方）。
   *   ジェネレーターの一番下のフレームの「呼び出した地点」は、毎回 next() を呼んだ地点（prev の今の環境）にする
   * - 'yield'：prev はつながっていたジェネレーター。つなげた所（base）から上を、ジェネレーター自身のスタックとして切り離す
   */
  switchFlow(next, prev, how) {
    if (prev) {
      const e = this.#flows.get(prev.id);
      const base = how === 'yield' ? (e.base ?? 0) : 0;
      e.saved = base
        ? { callStack: this.callStack.slice(base), frameEnvStack: this.frameEnvStack.slice(base), callSiteEnvs: this.callSiteEnvs.slice(base), curEnv: this.curEnv }
        : { callStack: this.callStack, frameEnvStack: this.frameEnvStack, callSiteEnvs: this.callSiteEnvs, curEnv: this.curEnv };
      e.frozen = e.saved.callStack.map(f => ({ ...f }));
      e.loc = this.trace[this.trace.length - 1]?.loc ?? e.loc;
      if (how === 'yield') {
        e.base = null; e.joinedTo = null;
        // yield で止まったコルーチンの変数の写し（フレームごと）。メモリのビューが箱に描く（ADR-010 の 2・台帳 XR-027）。
        // 止まっている間、自分の変数は変わらないので、止まった時に 1 回だけ写す（写しの対応表は別。中の配列などは、STACK の物と同じ箱にならない）
        const sv = e.saved, seen = new Map();
        e.vars = Object.freeze(sv.frameEnvStack.map((fe, i) => Object.freeze(fe.snapshotFrom(sv.callSiteEnvs[i + 1] ?? sv.curEnv, seen, this.clone))));
      }
    }
    const n = this.#flows.get(next.id);
    n.vars = null;
    if (how === 'next') {
      const own = n.saved ?? { callStack: [], frameEnvStack: [], callSiteEnvs: [], curEnv: null };
      const site = this.curEnv;
      n.base = this.callStack.length;
      n.joinedTo = prev.id;
      this.callStack = this.callStack.concat(own.callStack);
      this.frameEnvStack = this.frameEnvStack.concat(own.frameEnvStack);
      this.callSiteEnvs = this.callSiteEnvs.concat(own.callSiteEnvs.length ? [site, ...own.callSiteEnvs.slice(1)] : []);
      this.curEnv = own.curEnv ?? site;
      n.saved = null;
    } else if (n.saved) {
      ({ callStack: this.callStack, frameEnvStack: this.frameEnvStack, callSiteEnvs: this.callSiteEnvs, curEnv: this.curEnv } = n.saved);
      n.saved = null;
    }
    this.#curFlow = next;
    this.#flowList = null;
    // 前のイベントはほかの流れのものなので、外側のフレームの写しを使い回さない
    this.invalidate();
  }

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
    if (!this.#flows || this.#flows.size < 2) { this.#comm = null; return {}; }
    const races = this.#races;
    this.#races = null;
    const comm = this.#comm;
    this.#comm = null;
    if (!this.#flowList) {
      this.#flowList = Object.freeze([...this.#flows.values()].map(({ g, frozen, loc, base, joinedTo, vars }) => Object.freeze({
        id: g.id, name: g.name, kind: g.kind, state: g.state, wait: g.wait ?? null, createdAt: g.createdAt ?? null,
        // 動いている流れのコールスタックは、イベントの callStack
        loc: g === this.#curFlow ? null : loc, callStack: g === this.#curFlow ? null : frozen,
        // next() でつながっているジェネレーター：イベントの callStack の base から上が自分のフレーム、下は joinedTo の流れ（ADR-010 の 2）
        ...(joinedTo ? { joinedTo, base } : {}),
        // yield で止まっているコルーチンの変数（フレームごと。終わったら持たない）
        ...(vars && g !== this.#curFlow && g.state !== 'done' ? { vars } : {}),
      })));
    }
    return { flow: this.#curFlow.id, flows: this.#flowList, ...(races ? { races } : {}), ...(comm ? { comm } : {}) };
  }
}
