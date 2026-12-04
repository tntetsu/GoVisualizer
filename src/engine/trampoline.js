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
/** 今のゴルーチンが待つ（チャネル・sync）。待ちの列に自分を入れてから yield する */
export const BLOCK = 'block';
/** runtime.Gosched()：今のゴルーチンを全体の列の後ろへ回す */
export const GOSCHED = 'gosched';

/**
 * 手渡し（ADR-010 の 2。iter.Pull のコルーチン）：今の流れを止めて、流れ to を動かす（スケジューラーの列を通さない。本物の coroswitch）。
 * how は 'next'（呼んだ側 → ジェネレーター。ジェネレーターのフレームを呼んだ側のスタックの上につなげる）か
 * 'yield'（ジェネレーター → 呼んだ側。止まった・終わった）
 */
export class Handoff {
  constructor(to, how) { this.to = to; this.how = how; }
}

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
    // 入れ子の駆動役（組み込みの側から利用者の関数を呼び戻す所）の中では、流れを切り替えられない
    if (r.value instanceof Handoff) throw new Error('組み込みの関数の中から呼ばれた関数では、iter.Pull の next・stop はまだ使えません');
    // 止まる所（'tick' など）：入れ子の駆動役（組み込みの側から利用者の関数を呼び戻す所）では切り替えない（ADR-005 の決定の 4）
    if (typeof r.value === 'string') continue;
    stack.push(r.value);
  }
}

/**
 * ゴルーチンのスケジューラー（ADR-009 の 1）。本物の GOMAXPROCS=1 の規則をまねる：
 * - 次に動く席（runnext）が 1 つ、自分の列（local）、全体の列（global）
 * - `go f()` と待ちが解けたゴルーチンは次に動く席へ（前にいたものは自分の列の後ろへ）
 * - runtime.Gosched() は全体の列の後ろへ
 * - 動いているゴルーチンは、待つ・Gosched・終わるまで動き続ける。次は、次に動く席 → 自分の列 → 全体の列の順に選ぶ
 *   （数が 61 の倍数のときは全体の列を先に見る。本物の schedule() の公平さ）
 * - 仮の時計（time.Sleep・time.After）：本当には待たない。どのゴルーチンも動けなくなったら、時計をいちばん早いタイマーの時刻まで進め、
 *   その時刻のタイマーを作った順に鳴らす（眠っていたゴルーチンは起きる時刻の順に動く）。タイマーもなければデッドロック
 * main のゴルーチン（番号 1）が終わると、ほかのゴルーチンが残っていてもプログラムは終わる（本物と同じ。残ったものはリーク）。
 *
 * 記録（recorder）には、切り替えるたびに switchFlow() で知らせる（ADR-008。流れの欄）
 */
export class Scheduler {
  constructor(recorder) {
    this.recorder = recorder;
    /** @type {Goroutine[]} */
    this.all = [];
    this.runnext = null;
    this.local = [];
    this.global = [];
    // 本物の runtime.main が main.main を呼ぶまでに数える回数（ランタイムのゴルーチン）。本物でも実行ごとに 1 ずれることがある
    this.schedTicks = 6;
    this.cur = null;
    /** 仮の時計（ナノ秒）と、まだ鳴っていないタイマー（{ when, seq, fire }） */
    this.now = 0;
    this.timers = [];
    this.timerSeq = 0;
  }

  /** 仮の時計で d ナノ秒後に fire() を呼ぶタイマー */
  addTimer(d, fire) {
    this.timers.push({ when: this.now + d, seq: this.timerSeq++, fire });
  }

  /** 時計をいちばん早いタイマーまで進めて鳴らす。タイマーがなければ false */
  #advance() {
    if (!this.timers.length) return false;
    this.timers.sort((a, b) => a.when - b.when || a.seq - b.seq);
    const when = this.timers[0].when;
    if (when > this.now) this.now = when;
    while (this.timers.length && this.timers[0].when <= this.now) this.timers.shift().fire();
    return true;
  }

  /** ゴルーチンを作る（まだ動かさない） */
  #make(gen, info) {
    const g = { id: this.all.length + 1, stack: [gen], val: undefined, err: undefined, hasErr: false, state: 'runnable', wait: null, ...info };
    this.all.push(g);
    return g;
  }

  /** iter.Pull のコルーチン（種類 generator）を作る。列には入れず、手渡し（Handoff）でだけ動く */
  coro(gen, info) {
    const g = this.#make(gen, { ...info, kind: 'generator' });
    g.state = 'waiting';
    g.wait = 'coroutine';
    this.recorder.addFlow?.(g);
    return g;
  }

  /** go 文：新しいゴルーチンを次に動く席に入れる */
  spawn(gen, info) {
    const g = this.#make(gen, info);
    this.recorder.addFlow?.(g);
    this.#putNext(g);
    return g;
  }

  /** 待っていたゴルーチンを動ける状態にする（チャネルの相手が来た） */
  ready(g, val) {
    g.state = 'runnable';
    g.wait = null;
    g.val = val;
    this.recorder.updateFlow?.(g);
    this.#putNext(g);
  }

  #putNext(g) {
    if (this.runnext) this.local.push(this.runnext);
    this.runnext = g;
  }

  /**
   * 次に動かすゴルーチンを選ぶ。本物の findRunnable と execute：数（schedtick）が 61 の倍数なら全体の列を先に見る。
   * 次に動く席から選んだときは数えない（inheritTime）
   */
  #pick() {
    if (this.schedTicks % 61 === 0 && this.global.length) { this.schedTicks++; return this.global.shift(); }
    if (this.runnext) { const g = this.runnext; this.runnext = null; return g; }
    if (this.local.length) { this.schedTicks++; return this.local.shift(); }
    if (this.global.length) { this.schedTicks++; return this.global.shift(); }
    return null;
  }

  /** 動いていない・終わっていないゴルーチン（デッドロック・リークの一覧） */
  get waiting() { return this.all.filter(g => g.state === 'waiting'); }

  /**
   * main のゴルーチン（gen）から動かし、main が終わったら戻り値を返す。
   * どのゴルーチンも動けなくなったら onDeadlock() の投げるものを投げる。ゴルーチンの中の例外（パニック）はそのまま投げる
   */
  run(gen, info, onDeadlock) {
    const main = this.#make(gen, info);
    this.recorder.addFlow?.(main);
    this.cur = main;
    main.state = 'running';
    this.recorder.switchFlow?.(main, null);
    for (;;) {
      const g = this.cur;
      const out = this.#step(g);
      // 手渡しの相手（how は記録に渡す。'next'・'yield'）。なければ列から選ぶ
      let next = null, how;
      if (out.done) {
        g.state = 'done';
        this.recorder.updateFlow?.(g);
        if (g === main) return out.value;
        // コルーチンが終わったら、最後に next() を呼んだ流れへ戻る
        if (g.kind === 'generator') { next = g.coroCaller; how = 'yield'; }
      } else if (out.op === GOSCHED) {
        g.state = 'runnable';
        this.global.push(g);
      } else if (out.op instanceof Handoff) {
        g.state = 'waiting';
        g.wait = 'coroutine';
        next = out.op.to;
        how = out.op.how;
        if (how === 'next') next.coroCaller = g;
      } else {
        g.state = 'waiting';
      }
      if (!next) {
        next = this.#pick();
        while (!next && this.#advance()) next = this.#pick();
        if (!next) throw onDeadlock(this);
      }
      next.state = 'running';
      next.wait = null;
      this.cur = next;
      this.recorder.switchFlow?.(next, g, how);
    }
  }

  /** ゴルーチン g を、待つ・Gosched・終わるまで動かす */
  #step(g) {
    const stack = g.stack;
    for (;;) {
      const top = stack[stack.length - 1];
      let r;
      try {
        if (g.hasErr) { g.hasErr = false; const e = g.err; g.err = undefined; r = top.throw(e); }
        else { const v = g.val; g.val = undefined; r = top.next(v); }
      } catch (e) {
        stack.pop();
        if (!stack.length) throw e;
        g.hasErr = true; g.err = e;
        continue;
      }
      if (r.done) {
        stack.pop();
        if (!stack.length) return { done: true, value: r.value };
        g.val = r.value;
        continue;
      }
      if (r.value === BLOCK || r.value === GOSCHED || r.value instanceof Handoff) return { op: r.value };
      if (typeof r.value === 'string') continue;
      stack.push(r.value);
    }
  }
}
