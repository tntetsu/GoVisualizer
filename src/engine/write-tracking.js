/**
 * write-tracking.js — 書き込みを数えて、外側のフレームの写しを作らずに済ませる（記録の時間を再帰の深さの 2 乗にしない）
 *
 * 共通コアの Recorder は、イベントごとに見えている全フレームの変数を写して、前のイベントと比べる（ADR-018）。
 * 写しの量は共有で抑えたが、写して比べる時間は深さに比例するので、深い再帰では全体が深さの 2 乗になる
 * （sum(1000) で 5.5 秒、sum(3000) で 81 秒）。
 *
 * 外側のフレーム（一番内側でないフレーム）の変数の写しが変わるのは、次のときだけ：
 * - そのフレームのスコープの変数に書き込んだ（スコープの bindings への set・delete。TrackedMap が数える）
 * - 配列・構造体・map などの中身を書き換えた（ポインタ・スライスの共有で、外側のフレームからも見える。
 *   評価器が noteHeapWrite() で知らせる）
 * - フレームを積んだ・降ろした（呼び出した地点の環境が変わる。pushFrame・popFrame が数える）
 * 前のイベントからこれがなければ、外側のフレームの写しとコールスタックは前のイベントのものをそのまま使い、
 * 一番内側のフレームと、今の環境（env）・グローバルのブロックだけを写す。
 *
 * **評価器の約束**：見えている物の中身を書き換えたら、必ず noteHeapWrite() を呼ぶ。外側のフレーム（Frame の物）は、
 * 一番内側でなくなった後は書き換えない。知らせ忘れると、外側のフレームが古い値のまま表示される。
 * 守れているかは、追跡あり・なしのトレースを全プログラムで比べるテストで確かめる（tests/engine.test.js）。
 */
import { Recorder } from 'js-interpreter/core';

let heapWrites = 0;
/** 前のイベントから書き込んだスコープ（多すぎたら諦めて全部を写す） */
const dirty = new Set();
let dirtyOverflow = false;
const DIRTY_MAX = 64;

/** 配列・構造体・map などの中身を書き換えた（評価器が呼ぶ） */
export function noteHeapWrite() { heapWrites++; }

function markDirty(scope) {
  if (dirty.size < DIRTY_MAX) dirty.add(scope);
  else dirtyOverflow = true;
}

/** スコープの変数の表。書き込んだら、どのスコープかを覚える */
export class TrackedMap extends Map {
  constructor(owner) { super(); this.owner = owner; }
  set(k, v) { if (this.owner) markDirty(this.owner); return super.set(k, v); }
  delete(k) { markDirty(this.owner); return super.delete(k); }
  clear() { markDirty(this.owner); super.clear(); }
}

/**
 * 書き込みを数えて、外側のフレームの写しを前のイベントと共有する Recorder。
 * options.trackWrites === false なら、共通コアの Recorder と同じ（追跡なし。比べるテストに使う）
 */
export class TrackingRecorder extends Recorder {
  #track;
  /** 前のイベントの後に、積んだ・降ろしたフレームの一番下の位置（これより下のフレームは変わっていない） */
  #minTouched = Infinity;
  #heapAt = -1;
  /** 深さ（フレームの数）ごとに、最後に使ったフレームの写しの配列とコールスタックの配列（降ろした後に使い回す） */
  #byDepth = [];

  constructor(maxSteps = 0, options = {}) {
    super(maxSteps, options);
    this.#track = options.trackWrites !== false && this.sharer !== null;
  }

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
      if (how === 'yield') { e.base = null; e.joinedTo = null; }
    }
    const n = this.#flows.get(next.id);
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
    this.#minTouched = 0;
  }

  /** データ競合の候補（ADR-009 の 3。race.js）。次のイベントの races に入れる */
  #races = null;
  noteRace(r) { (this.#races ??= []).push(Object.freeze(r)); }

  eventExtras() {
    if (!this.#flows || this.#flows.size < 2) return {};
    const races = this.#races;
    this.#races = null;
    if (!this.#flowList) {
      this.#flowList = Object.freeze([...this.#flows.values()].map(({ g, frozen, loc, base, joinedTo }) => Object.freeze({
        id: g.id, name: g.name, kind: g.kind, state: g.state, wait: g.wait ?? null, createdAt: g.createdAt ?? null,
        // 動いている流れのコールスタックは、イベントの callStack
        loc: g === this.#curFlow ? null : loc, callStack: g === this.#curFlow ? null : frozen,
        // next() でつながっているジェネレーター：イベントの callStack の base から上が自分のフレーム、下は joinedTo の流れ（ADR-010 の 2）
        ...(joinedTo ? { joinedTo, base } : {}),
      })));
    }
    return races ? { flow: this.#curFlow.id, flows: this.#flowList, races } : { flow: this.#curFlow.id, flows: this.#flowList };
  }

  pushFrame(frame, callEnv) {
    // 今の一番内側は、呼び出した地点の環境で写し直す
    this.#minTouched = Math.min(this.#minTouched, this.frameEnvStack.length - 1);
    super.pushFrame(frame, callEnv);
  }

  popFrame() {
    super.popFrame();
    this.#minTouched = Math.min(this.#minTouched, this.frameEnvStack.length - 1);
  }

  snapshotEvent(env, withValue, rawValue) {
    const prev = this.trace[this.trace.length - 1];
    const n = this.frameEnvStack.length;
    // 外側のフレームのうち、前のイベントのものをそのまま使えるもの（位置 0〜keep-1）
    let keep = 0;
    if (this.#track && prev && heapWrites === this.#heapAt && !dirtyOverflow && n > 1) {
      const inner = this.#innermostChain(env, n);
      if ([...dirty].every(s => inner.has(s) || !s.parent)) keep = Math.max(0, Math.min(this.#minTouched, n - 1, prev.frameEnvs.length - 1));
    }
    this.#heapAt = heapWrites;
    this.#minTouched = Infinity;
    dirty.clear();
    dirtyOverflow = false;
    if (keep === 0) return this.#reuseByDepth(super.snapshotEvent(env, withValue, rawValue), prev);

    // 一番内側（と、積んだ・降ろした所から上）だけを写す
    const seen = new Map();
    const fresh = {
      env: env.snapshot(seen, this.clone),
      frameEnvs: [],
      globalBlockVars: this.callSiteEnvs[0]?.snapshotBlocks(seen, this.clone) ?? {},
    };
    for (let i = keep; i < n; i++) fresh.frameEnvs.push(this.frameEnvStack[i].snapshotFrom(this.callSiteEnvs[i + 1] ?? env, seen, this.clone));
    const value = withValue ? this.clone(rawValue, seen) : undefined;
    const tailPrev = { env: prev.env, frameEnvs: prev.frameEnvs.slice(keep), globalBlockVars: prev.globalBlockVars };
    const shared = this.sharer.share(seen, fresh, tailPrev, value);
    const sameTail = shared.frameEnvs === tailPrev.frameEnvs && prev.frameEnvs.length === n;
    return this.#reuseByDepth({
      callStack: this.#callStack(prev.callStack, keep),
      env: shared.env,
      frameEnvs: sameTail ? prev.frameEnvs : prev.frameEnvs.slice(0, keep).concat(shared.frameEnvs),
      globalBlockVars: shared.globalBlockVars,
      value: shared.value,
    }, prev);
  }

  /**
   * フレームを降ろした後の配列は、積む前と同じ中身になることが多い。深さごとに最後に使った配列を覚えておき、
   * 要素がすべて同じ物なら使い回す（新しい配列を作ったときだけ比べる）
   */
  #reuseByDepth(r, prev) {
    if (!this.#track) return r;
    const n = r.frameEnvs.length;
    const c = this.#byDepth[n];
    const sameArr = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    if (c) {
      if (r.frameEnvs !== prev?.frameEnvs && r.frameEnvs !== c.frameEnvs && sameArr(r.frameEnvs, c.frameEnvs)) r.frameEnvs = c.frameEnvs;
      if (r.callStack !== prev?.callStack && r.callStack !== c.callStack && sameArr(r.callStack, c.callStack)) r.callStack = c.callStack;
    }
    this.#byDepth[n] = { frameEnvs: r.frameEnvs, callStack: r.callStack };
    return r;
  }

  /** 今の環境から、一番内側のフレームの呼び出しの環境までのスコープ */
  #innermostChain(env, n) {
    const top = this.frameEnvStack[n - 1];
    const set = new Set();
    for (let e = env; e; e = e.parent) { set.add(e); if (e === top) break; }
    return set;
  }

  /** コールスタックの写し：位置 keep より下は前のイベントのものを使う */
  #callStack(prev, keep) {
    const n = this.callStack.length;
    const same = (f, p) => {
      const ka = Object.keys(f), kb = Object.keys(p);
      return ka.length === kb.length && ka.every((k, j) => k === kb[j] && Object.is(f[k], p[k]));
    };
    const tail = [];
    let changed = prev.length !== n;
    for (let i = keep; i < n; i++) {
      const p = prev[i];
      if (p && same(this.callStack[i], p)) tail.push(p);
      else { tail.push({ ...this.callStack[i] }); changed = true; }
    }
    return changed ? prev.slice(0, keep).concat(tail) : prev;
  }
}
