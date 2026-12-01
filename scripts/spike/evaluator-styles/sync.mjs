/**
 * sync.mjs — A. 同期の再帰（今の評価器の形）
 *
 * 次にすることが JS の呼び出しスタックの中にあるので、途中で止まって待てない。
 * 入力が足りなければ NeedInput を投げる（「最初から再実行する」方式の前提）。ゴルーチンは作れない。
 */
import { Rec, Ret, STATEMENTS, literal, binop, calleeName, world, NeedInput } from './common.mjs';

export function run(prog, { input = [], trace = true } = {}) {
  const rec = new Rec({ on: trace });
  const w = world(input);
  const callFn = (d, args) => {
    const frame = { name: d.id.name, vars: Object.create(null), g: 0 };
    d.params.forEach((p, i) => { frame.vars[p.name] = args[i]; });
    const r = ev(d.body, frame);
    return r instanceof Ret ? r.v : undefined;
  };
  function ev(n, f) {
    rec.ev(n, 'enter', f);
    const v = ev0(n, f);
    rec.ev(n, 'exit', f);
    return v;
  }
  function ev0(n, f) {
    switch (n.type) {
      case 'BlockStatement':
        for (const s of n.body) { const r = ev(s, f); if (r instanceof Ret) return r; }
        return undefined;
      case 'VariableDeclaration':
        n.declarations.forEach((d, i) => { f.vars[d.id.name] = ev(n.values[i], f); });
        return undefined;
      case 'ExpressionStatement': ev(n.expression, f); return undefined;
      case 'AssignmentExpression': {
        const v = ev(n.right, f);
        f.vars[n.left.name] = n.operator === '=' ? v : binop(n.operator[0], f.vars[n.left.name], v);
        return undefined;
      }
      case 'UpdateExpression': f.vars[n.argument.name] += n.operator === '++' ? 1 : -1; return undefined;
      case 'IfStatement':
        if (ev(n.test, f)) return ev(n.consequent, f);
        return n.alternate ? ev(n.alternate, f) : undefined;
      case 'ForStatement':
        if (n.init) ev(n.init, f);
        while (!n.test || ev(n.test, f)) {
          const r = ev(n.body, f);
          if (r instanceof Ret) return r;
          if (n.update) ev(n.update, f);
        }
        return undefined;
      case 'ReturnStatement': return new Ret(n.arguments.length ? ev(n.arguments[0], f) : undefined);
      case 'BinaryExpression': return binop(n.operator, ev(n.left, f), ev(n.right, f));
      case 'Identifier': return n.name in f.vars ? f.vars[n.name] : literal(n);
      case 'Literal': return literal(n);
      case 'CallExpression': {
        const name = calleeName(n);
        if (name === 'spawn') throw new Error('同期の再帰の評価器では、ゴルーチンを途中で止めて切り替えられない');
        if (name === 'newChan' || name === 'send' || name === 'recv') throw new Error('同期の再帰の評価器では、チャネルで待てない');
        const args = n.arguments.map(a => ev(a, f));
        if (name === 'println') { w.out.push(args.join(' ')); return undefined; }
        if (name === 'readInt') { if (!w.input.length) throw new NeedInput(); return w.input.shift(); }
        return callFn(prog.funcs.get(name), args);
      }
    }
    throw new Error(`type ${n.type}`);
  }
  callFn(prog.funcs.get('main'), []);
  return { out: w.out, events: rec.events };
}
