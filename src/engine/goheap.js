/**
 * goheap.js — 本物の Go の container/heap（src/container/heap/heap.go）を 1 行ずつ写したもの（ADR-013）
 *
 * 利用者の Len・Less・Swap・Push・Pop を呼ぶ順序と回数が本物と同じになるように写す（gosort.js と同じやり方）。
 * 空のヒープの Pop も、本物と同じく先に Swap(0, -1) を呼ぶので、利用者の Swap の中で index out of range になる。
 * h は { len() → number, less(i, j) → bool, swap(i, j), push(x), pop() → any }。
 * 元のソースは Copyright 2009 The Go Authors（BSD-3-Clause。配布物の先頭のライセンスの表示に書く。ADR-014 決定 5）
 */

/** Go の整数の割り算（0 の方へ切り捨てる） */
const quo = (a, b) => Math.trunc(a / b);

export function init(h) {
  const n = h.len();
  for (let i = quo(n, 2) - 1; i >= 0; i--) down(h, i, n);
}

export function push(h, x) {
  h.push(x);
  up(h, h.len() - 1);
}

export function pop(h) {
  const n = h.len() - 1;
  h.swap(0, n);
  down(h, 0, n);
  return h.pop();
}

export function remove(h, i) {
  const n = h.len() - 1;
  if (n !== i) {
    h.swap(i, n);
    if (!down(h, i, n)) up(h, i);
  }
  return h.pop();
}

export function fix(h, i) {
  if (!down(h, i, h.len())) up(h, i);
}

function up(h, j) {
  for (;;) {
    const i = quo(j - 1, 2);   // 親
    if (i === j || !h.less(j, i)) break;
    h.swap(i, j);
    j = i;
  }
}

function down(h, i0, n) {
  let i = i0;
  for (;;) {
    const j1 = 2 * i + 1;
    if (j1 >= n || j1 < 0) break;
    let j = j1;   // 左の子
    const j2 = j1 + 1;
    if (j2 < n && h.less(j2, j1)) j = j2;   // 右の子
    if (!h.less(j, i)) break;
    h.swap(i, j);
    i = j;
  }
  return i > i0;
}
