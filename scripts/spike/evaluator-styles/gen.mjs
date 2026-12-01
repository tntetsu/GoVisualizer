/**
 * gen.mjs — B1. ジェネレーター（function* evaluate、再帰は yield* で委ねる）
 *
 * 文に入った所で yield 'tick'、チャネル・入力で待つ所で yield 'block'・'input'。JS エンジンが、止まった所から続ける
 * ための状態（明示的なスタックの役）を持つ。同期の形から機械的に書き換えられる（ev(…) → yield* ev(…)）。
 * yield* の入れ子は、再開のたびに入れ子の深さだけ JS のスタックを使うので、再帰の深さの上限は残る。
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
    const r = yield* ev(d.body, frame);
    return r instanceof Ret ? r.v : undefined;
  }
  const go = (d, args) => {
    const it = callFn(d, args, gid++);
    sch.spawn(() => { const r = it.next(); return r.done ? 'done' : r.value; });
  };
  function* ev(n, f) {
    rec.ev(n, 'enter', f);
    if (STATEMENTS.has(n.type)) yield 'tick';
    const v = yield* ev0(n, f);
    rec.ev(n, 'exit', f);
    return v;
  }
  function* ev0(n, f) {
    switch (n.type) {
      case 'BlockStatement':
        for (const s of n.body) { const r = yield* ev(s, f); if (r instanceof Ret) return r; }
        return undefined;
      case 'VariableDeclaration':
        for (let i = 0; i < n.declarations.length; i++) f.vars[n.declarations[i].id.name] = yield* ev(n.values[i], f);
        return undefined;
      case 'ExpressionStatement': yield* ev(n.expression, f); return undefined;
      case 'AssignmentExpression': {
        const v = yield* ev(n.right, f);
        f.vars[n.left.name] = n.operator === '=' ? v : binop(n.operator[0], f.vars[n.left.name], v);
        return undefined;
      }
      case 'UpdateExpression': f.vars[n.argument.name] += n.operator === '++' ? 1 : -1; return undefined;
      case 'IfStatement':
        if (yield* ev(n.test, f)) return yield* ev(n.consequent, f);
        return n.alternate ? yield* ev(n.alternate, f) : undefined;
      case 'ForStatement':
        if (n.init) yield* ev(n.init, f);
        while (!n.test || (yield* ev(n.test, f))) {
          const r = yield* ev(n.body, f);
          if (r instanceof Ret) return r;
          if (n.update) yield* ev(n.update, f);
        }
        return undefined;
      case 'ReturnStatement': return new Ret(n.arguments.length ? yield* ev(n.arguments[0], f) : undefined);
      case 'BinaryExpression': { const a = yield* ev(n.left, f); return binop(n.operator, a, yield* ev(n.right, f)); }
      case 'Identifier': return n.name in f.vars ? f.vars[n.name] : literal(n);
      case 'Literal': return literal(n);
      case 'CallExpression': {
        const name = calleeName(n);
        if (name === 'spawn') {
          const args = [];
          for (const a of n.arguments.slice(1)) args.push(yield* ev(a, f));
          go(prog.funcs.get(n.arguments[0].name), args);
          return undefined;
        }
        const args = [];
        for (const a of n.arguments) args.push(yield* ev(a, f));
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
        return yield* callFn(prog.funcs.get(name), args, f.g);
      }
    }
    throw new Error(`type ${n.type}`);
  }
  go(prog.funcs.get('main'), []);
  return { sch, w, rec };
}
