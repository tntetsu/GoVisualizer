/**
 * dump-tree.mjs — `@lezer/go` の木を表示する（確認用。lezer の読み方を調べるときに使う。ADR-001）
 *
 *   node scripts/dev/dump-tree.mjs main.go
 */
import { parser } from '@lezer/go';
import { readFileSync } from 'node:fs';
const src = process.argv[2] === '-' ? readFileSync(0, 'utf8') : readFileSync(process.argv[2], 'utf8');
const tree = parser.parse(src);
function dump(c, d) {
  const t = src.slice(c.from, c.to);
  console.log('  '.repeat(d) + c.name + (c.type.isError ? ' !!ERR' : '') + (t.length < 40 && !t.includes('\n') ? '  ' + JSON.stringify(t) : ''));
  if (c.firstChild()) { do dump(c, d + 1); while (c.nextSibling()); c.parent(); }
}
dump(tree.cursor(), 0);
