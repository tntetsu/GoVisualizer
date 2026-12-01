/**
 * tramp.mjs — B2. ジェネレーター＋トランポリン（子の評価を yield で駆動役に渡し、入れ子をデータのスタックで持つ）
 *
 * B1 の yield ev(…) を yield ev(…) に変え、子のジェネレーターを駆動役（driver）が自分のスタック（JS の配列）に積む。
 * 再開しても JS のスタックは深くならないので、再帰の深さの上限はメモリだけになる。書き換えは B1 と同じく機械的。
 */
import { Rec, Ret, STATEMENTS, literal, binop, calleeName, world, newChan } from './common.mjs';
import { scheduler } from './sched.mjs';

export function start(prog, { input = [], trace = true } = {}) {
  const rec = new Rec({ on: trace });
  const w = world(input);
  w.progress = 0;
  const sch = scheduler(w);
  let gid = 0;
  function* callFn(d, args, g) {
    const frame = { name: d.id.name, vars: Object.create(null), g };
    d.params.forEach((p, i) => { frame.vars[p.name] = args[i]; });
    const r = yield ev(d.body, frame);
    return r instanceof Ret ? r.v : undefined;
  }
  /** 駆動役：ジェネレーターのスタックを回し、文字列（止まった理由）が出たら返す */
  const go = (d, args) => {
    const stack = [callFn(d, args, gid++)];
    let val;
    sch.spawn(() => {
      for (;;) {
        const r = stack[stack.length - 1].next(val);
        val = undefined;
        if (r.done) {
          stack.pop();
          if (!stack.length) return 'done';
          val = r.value;
          continue;
        }
        if (typeof r.value === 'string') return r.value;
        stack.push(r.value);
      }
    });
  };
  function* ev(n, f) {
    rec.ev(n, 'enter', f);
    if (STATEMENTS.has(n.type)) yield 'tick';
    const v = yield* ev0(n, f);   // ev0 への委ねは 1 段だけ（子は yield で駆動役へ）
    rec.ev(n, 'exit', f);
    return v;
  }
  function* ev0(n, f) {
    switch (n.type) {
      case 'BlockStatement':
        for (const s of n.body) { const r = yield ev(s, f); if (r instanceof Ret) return r; }
        return undefined;
      case 'VariableDeclaration':
        for (let i = 0; i < n.declarations.length; i++) f.vars[n.declarations[i].id.name] = yield ev(n.values[i], f);
        return undefined;
      case 'ExpressionStatement': yield ev(n.expression, f); return undefined;
      case 'AssignmentExpression': {
        const v = yield ev(n.right, f);
        f.vars[n.left.name] = n.operator === '=' ? v : binop(n.operator[0], f.vars[n.left.name], v);
        return undefined;
      }
      case 'UpdateExpression': f.vars[n.argument.name] += n.operator === '++' ? 1 : -1; return undefined;
      case 'IfStatement':
        if (yield ev(n.test, f)) return yield ev(n.consequent, f);
        return n.alternate ? yield ev(n.alternate, f) : undefined;
      case 'ForStatement':
        if (n.init) yield ev(n.init, f);
        while (!n.test || (yield ev(n.test, f))) {
          const r = yield ev(n.body, f);
          if (r instanceof Ret) return r;
          if (n.update) yield ev(n.update, f);
        }
        return undefined;
      case 'ReturnStatement': return new Ret(n.arguments.length ? yield ev(n.arguments[0], f) : undefined);
      case 'BinaryExpression': { const a = yield ev(n.left, f); return binop(n.operator, a, yield ev(n.right, f)); }
      case 'Identifier': return n.name in f.vars ? f.vars[n.name] : literal(n);
      case 'Literal': return literal(n);
      case 'CallExpression': {
        const name = calleeName(n);
        if (name === 'spawn') {
          const args = [];
          for (const a of n.arguments.slice(1)) args.push(yield ev(a, f));
          go(prog.funcs.get(n.arguments[0].name), args);
          return undefined;
        }
        const args = [];
        for (const a of n.arguments) args.push(yield ev(a, f));
        switch (name) {
          case 'println': w.out.push(args.join(' ')); return undefined;
          case 'newChan': return newChan(w);
          case 'send': {
            const [ch, v] = args;
            while (ch.slot) yield 'block';
            const ticket = { v, taken: false };
            ch.slot = ticket; w.progress++;
            while (!ticket.taken) yield 'block';
            return undefined;
          }
          case 'recv': {
            const [ch] = args;
            while (!ch.slot) yield 'block';
            const t = ch.slot; ch.slot = null; t.taken = true; w.progress++;
            return t.v;
          }
          case 'readInt':
            while (!w.input.length) yield 'input';
            return w.input.shift();
        }
        return yield callFn(prog.funcs.get(name), args, f.g);
      }
    }
    throw new Error(`type ${n.type}`);
  }
  go(prog.funcs.get('main'), []);
  return { sch, w, rec };
}
