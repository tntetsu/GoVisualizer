/**
 * stack.mjs — C. 明示的なスタック（ノードごとの状態機械）
 *
 * 評価の途中の状態（どのノードの、どこまで進んだか）を、JS の呼び出しスタックでなく、データのスタック K に持つ。
 * 1 回の resume() は、止まる理由（'tick'・'block'・'input'・'done'）が出るまで K を回す。実行の状態がただのデータなので、
 * 保存して再開する・別の Worker に渡す・値を書き換えて続ける、が自然にできる。再帰の深さの上限はメモリだけ。
 * 書き換えは機械的でない（ノードの種類ごとに、子を評価する所で区切った状態の番号 st を手で書く）。
 */
import { Rec, Ret, STATEMENTS, literal, binop, calleeName, world, newChan } from './common.mjs';
import { scheduler } from './sched.mjs';

export function start(prog, { input = [], trace = true } = {}) {
  const rec = new Rec({ on: trace });
  const w = world(input);
  w.progress = 0;
  const sch = scheduler(w);
  let gid = 0;

  function go(d, args) {
    const g = gid++;
    const K = [{ n: { type: 'Fn' }, d, args, st: 0, entered: true }];
    let ret;
    const push = (n, f) => { K.push({ n, f, st: 0, entered: false }); };
    const done = (v) => ({ done: v });

    function step(k) {
      const n = k.n, f = k.f;
      switch (n.type) {
        case 'Fn':
          if (k.st === 0) {
            k.frame = { name: k.d.id.name, vars: Object.create(null), g };
            k.d.params.forEach((p, i) => { k.frame.vars[p.name] = k.args[i]; });
            push(k.d.body, k.frame); k.st = 1; return undefined;
          }
          return done(ret instanceof Ret ? ret.v : undefined);
        case 'BlockStatement':
          if (k.st === 0) { k.i = 0; k.st = 1; }
          if (k.i > 0 && ret instanceof Ret) return done(ret);
          if (k.i < n.body.length) { push(n.body[k.i++], f); return undefined; }
          return done(undefined);
        case 'VariableDeclaration':
          if (k.st === 0) { k.i = 0; k.st = 1; } else f.vars[n.declarations[k.i - 1].id.name] = ret;
          if (k.i < n.values.length) { push(n.values[k.i++], f); return undefined; }
          return done(undefined);
        case 'ExpressionStatement':
          if (k.st === 0) { push(n.expression, f); k.st = 1; return undefined; }
          return done(undefined);
        case 'AssignmentExpression':
          if (k.st === 0) { push(n.right, f); k.st = 1; return undefined; }
          f.vars[n.left.name] = n.operator === '=' ? ret : binop(n.operator[0], f.vars[n.left.name], ret);
          return done(undefined);
        case 'UpdateExpression':
          f.vars[n.argument.name] += n.operator === '++' ? 1 : -1;
          return done(undefined);
        case 'IfStatement':
          if (k.st === 0) { push(n.test, f); k.st = 1; return undefined; }
          if (k.st === 1) {
            k.st = 2;
            if (ret) { push(n.consequent, f); return undefined; }
            if (n.alternate) { push(n.alternate, f); return undefined; }
            return done(undefined);
          }
          return done(ret);
        case 'ForStatement':
          switch (k.st) {
            case 0: k.st = 1; if (n.init) { push(n.init, f); return undefined; } return undefined;
            case 1: if (n.test) { push(n.test, f); k.st = 2; } else k.st = 3; return undefined;
            case 2: if (!ret) return done(undefined); k.st = 3; return undefined;
            case 3: push(n.body, f); k.st = 4; return undefined;
            case 4:
              if (ret instanceof Ret) return done(ret);
              if (n.update) { push(n.update, f); k.st = 5; return undefined; }
              k.st = 1; return undefined;
            default: k.st = 1; return undefined;
          }
        case 'ReturnStatement':
          if (k.st === 0) {
            if (!n.arguments.length) return done(new Ret(undefined));
            push(n.arguments[0], f); k.st = 1; return undefined;
          }
          return done(new Ret(ret));
        case 'BinaryExpression':
          if (k.st === 0) { push(n.left, f); k.st = 1; return undefined; }
          if (k.st === 1) { k.a = ret; push(n.right, f); k.st = 2; return undefined; }
          return done(binop(n.operator, k.a, ret));
        case 'Identifier': return done(n.name in f.vars ? f.vars[n.name] : literal(n));
        case 'Literal': return done(literal(n));
        case 'CallExpression': {
          if (k.st === 0) {
            k.name = calleeName(n);
            k.argNodes = k.name === 'spawn' ? n.arguments.slice(1) : n.arguments;
            k.args = []; k.i = 0; k.st = 1;
          } else if (k.st === 1 && k.i > 0) k.args.push(ret);
          if (k.st === 1) {
            if (k.i < k.argNodes.length) { push(k.argNodes[k.i++], f); return undefined; }
            k.st = 2;
          }
          const a = k.args;
          switch (k.name) {
            case 'spawn': go(prog.funcs.get(n.arguments[0].name), a); return done(undefined);
            case 'println': w.out.push(a.join(' ')); return done(undefined);
            case 'newChan': return done(newChan(w));
            case 'send': {
              const ch = a[0];
              if (k.st === 2) {
                if (ch.slot) return 'block';
                k.ticket = { v: a[1], taken: false }; ch.slot = k.ticket; w.progress++; k.st = 3;
              }
              return k.ticket.taken ? done(undefined) : 'block';
            }
            case 'recv': {
              const ch = a[0];
              if (!ch.slot) return 'block';
              const t = ch.slot; ch.slot = null; t.taken = true; w.progress++;
              return done(t.v);
            }
            case 'readInt':
              if (!w.input.length) return 'input';
              return done(w.input.shift());
          }
          if (k.st === 2) { K.push({ n: { type: 'Fn' }, d: prog.funcs.get(k.name), args: a, st: 0, entered: true }); k.st = 4; return undefined; }
          return done(ret);
        }
      }
      throw new Error(`type ${n.type}`);
    }

    sch.spawn(() => {
      for (;;) {
        if (!K.length) return 'done';
        const k = K[K.length - 1];
        if (!k.entered) {
          k.entered = true;
          rec.ev(k.n, 'enter', k.f);
          if (STATEMENTS.has(k.n.type)) return 'tick';
        }
        const r = step(k);
        if (typeof r === 'string') return r;
        if (r) {
          K.pop();
          if (k.n.type !== 'Fn') rec.ev(k.n, 'exit', k.f);
          ret = r.done;
        }
      }
    });
  }

  go(prog.funcs.get('main'), []);
  return { sch, w, rec };
}
