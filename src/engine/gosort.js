/**
 * gosort.js — 本物の Go の sort パッケージの並べ方（pdqsort と、安定な並べ方の stable）を写したもの
 *
 * 利用者の less・Less・Swap を呼ぶ順序と回数が本物と同じになるように、Go の src/sort/zsortfunc.go を 1 行ずつ写す
 * （less の中で数えた回数・安定でない並べ方の同じ値の並びも本物とそろう）。
 * data は { less(i, j) → bool, swap(i, j) }。
 * Copyright The Go Authors. BSD-3-Clause（配布物の先頭の表示に載せる。ADR-014 の 5）。
 */

const unknownHint = 0, increasingHint = 1, decreasingHint = 2;

/** bits.Len(uint(n)) */
export const bitsLen = (n) => (n <= 0 ? 0 : Math.floor(Math.log2(n)) + 1);

function insertionSort(data, a, b) {
  for (let i = a + 1; i < b; i++) {
    for (let j = i; j > a && data.less(j, j - 1); j--) data.swap(j, j - 1);
  }
}

function siftDown(data, lo, hi, first) {
  let root = lo;
  for (;;) {
    let child = 2 * root + 1;
    if (child >= hi) break;
    if (child + 1 < hi && data.less(first + child, first + child + 1)) child++;
    if (!data.less(first + root, first + child)) return;
    data.swap(first + root, first + child);
    root = child;
  }
}

function heapSort(data, a, b) {
  const first = a, lo = 0, hi = b - a;
  for (let i = Math.trunc((hi - 1) / 2); i >= 0; i--) siftDown(data, i, hi, first);
  for (let i = hi - 1; i >= 0; i--) {
    data.swap(first, first + i);
    siftDown(data, lo, i, first);
  }
}

/** pdqsort_func（sort.Slice・sort.Sort） */
export function pdqsort(data, a, b, limit) {
  const maxInsertion = 12;
  let wasBalanced = true, wasPartitioned = true;
  for (;;) {
    const length = b - a;
    if (length <= maxInsertion) { insertionSort(data, a, b); return; }
    if (limit === 0) { heapSort(data, a, b); return; }
    if (!wasBalanced) { breakPatterns(data, a, b); limit--; }
    let [pivot, hint] = choosePivot(data, a, b);
    if (hint === decreasingHint) {
      reverseRange(data, a, b);
      pivot = (b - 1) - (pivot - a);
      hint = increasingHint;
    }
    if (wasBalanced && wasPartitioned && hint === increasingHint) {
      if (partialInsertionSort(data, a, b)) return;
    }
    if (a > 0 && !data.less(a - 1, pivot)) {
      a = partitionEqual(data, a, b, pivot);
      continue;
    }
    const [mid, alreadyPartitioned] = partition(data, a, b, pivot);
    wasPartitioned = alreadyPartitioned;
    const leftLen = mid - a, rightLen = b - mid;
    const balanceThreshold = Math.trunc(length / 8);
    if (leftLen < rightLen) {
      wasBalanced = leftLen >= balanceThreshold;
      pdqsort(data, a, mid, limit);
      a = mid + 1;
    } else {
      wasBalanced = rightLen >= balanceThreshold;
      pdqsort(data, mid + 1, b, limit);
      b = mid;
    }
  }
}

function partition(data, a, b, pivot) {
  data.swap(a, pivot);
  let i = a + 1, j = b - 1;
  while (i <= j && data.less(i, a)) i++;
  while (i <= j && !data.less(j, a)) j--;
  if (i > j) { data.swap(j, a); return [j, true]; }
  data.swap(i, j);
  i++; j--;
  for (;;) {
    while (i <= j && data.less(i, a)) i++;
    while (i <= j && !data.less(j, a)) j--;
    if (i > j) break;
    data.swap(i, j);
    i++; j--;
  }
  data.swap(j, a);
  return [j, false];
}

function partitionEqual(data, a, b, pivot) {
  data.swap(a, pivot);
  let i = a + 1, j = b - 1;
  for (;;) {
    while (i <= j && !data.less(a, i)) i++;
    while (i <= j && data.less(a, j)) j--;
    if (i > j) break;
    data.swap(i, j);
    i++; j--;
  }
  return i;
}

function partialInsertionSort(data, a, b) {
  const maxSteps = 5, shortestShifting = 50;
  let i = a + 1;
  for (let step = 0; step < maxSteps; step++) {
    while (i < b && !data.less(i, i - 1)) i++;
    if (i === b) return true;
    if (b - a < shortestShifting) return false;
    data.swap(i, i - 1);
    if (i - a >= 2) {
      for (let j = i - 1; j >= 1; j--) {
        if (!data.less(j, j - 1)) break;
        data.swap(j, j - 1);
      }
    }
    if (b - i >= 2) {
      for (let j = i + 1; j < b; j++) {
        if (!data.less(j, j - 1)) break;
        data.swap(j, j - 1);
      }
    }
  }
  return false;
}

function breakPatterns(data, a, b) {
  const length = b - a;
  if (length >= 8) {
    let random = BigInt(length);
    const mask64 = (1n << 64n) - 1n;
    const next = () => {
      random ^= (random << 13n) & mask64;
      random ^= random >> 7n;
      random ^= (random << 17n) & mask64;
      return random;
    };
    const modulus = BigInt(2 ** bitsLen(length));
    const base = a + Math.trunc(length / 4) * 2;
    for (let idx = base - 1; idx <= base + 1; idx++) {
      let other = Number(next() & (modulus - 1n));
      if (other >= length) other -= length;
      data.swap(idx, a + other);
    }
  }
}

function choosePivot(data, a, b) {
  const shortestNinther = 50, maxSwaps = 4 * 3;
  const l = b - a;
  const swaps = { n: 0 };
  const q = Math.trunc(l / 4);
  let i = a + q, j = a + q * 2, k = a + q * 3;
  if (l >= 8) {
    if (l >= shortestNinther) {
      i = medianAdjacent(data, i, swaps);
      j = medianAdjacent(data, j, swaps);
      k = medianAdjacent(data, k, swaps);
    }
    j = median(data, i, j, k, swaps);
  }
  if (swaps.n === 0) return [j, increasingHint];
  if (swaps.n === maxSwaps) return [j, decreasingHint];
  return [j, unknownHint];
}

function order2(data, a, b, swaps) {
  if (data.less(b, a)) { swaps.n++; return [b, a]; }
  return [a, b];
}

function median(data, a, b, c, swaps) {
  [a, b] = order2(data, a, b, swaps);
  [b, c] = order2(data, b, c, swaps);
  [a, b] = order2(data, a, b, swaps);
  return b;
}

const medianAdjacent = (data, a, swaps) => median(data, a - 1, a, a + 1, swaps);

function reverseRange(data, a, b) {
  for (let i = a, j = b - 1; i < j; i++, j--) data.swap(i, j);
}

function swapRange(data, a, b, n) {
  for (let i = 0; i < n; i++) data.swap(a + i, b + i);
}

/** stable_func（sort.SliceStable） */
export function stable(data, n) {
  let blockSize = 20;
  let a = 0, b = blockSize;
  while (b <= n) {
    insertionSort(data, a, b);
    a = b;
    b += blockSize;
  }
  insertionSort(data, a, n);
  while (blockSize < n) {
    a = 0; b = 2 * blockSize;
    while (b <= n) {
      symMerge(data, a, a + blockSize, b);
      a = b;
      b += 2 * blockSize;
    }
    const m = a + blockSize;
    if (m < n) symMerge(data, a, m, n);
    blockSize *= 2;
  }
}

function symMerge(data, a, m, b) {
  if (m - a === 1) {
    let i = m, j = b;
    while (i < j) {
      const h = (i + j) >>> 1;
      if (data.less(h, a)) i = h + 1;
      else j = h;
    }
    for (let k = a; k < i - 1; k++) data.swap(k, k + 1);
    return;
  }
  if (b - m === 1) {
    let i = a, j = m;
    while (i < j) {
      const h = (i + j) >>> 1;
      if (!data.less(m, h)) i = h + 1;
      else j = h;
    }
    for (let k = m; k > i; k--) data.swap(k, k - 1);
    return;
  }
  const mid = (a + b) >>> 1;
  const n = mid + m;
  let start, r;
  if (m > mid) { start = n - b; r = mid; } else { start = a; r = m; }
  const p = n - 1;
  while (start < r) {
    const c = (start + r) >>> 1;
    if (!data.less(p - c, c)) start = c + 1;
    else r = c;
  }
  const end = n - start;
  if (start < m && m < end) rotate(data, start, m, end);
  if (a < start && start < mid) symMerge(data, a, start, mid);
  if (mid < end && end < b) symMerge(data, mid, end, b);
}

function rotate(data, a, m, b) {
  let i = m - a, j = b - m;
  while (i !== j) {
    if (i > j) { swapRange(data, m - i, m, j); i -= j; } else { swapRange(data, m - i, m + j - i, i); j -= i; }
  }
  swapRange(data, m - i, m, i);
}
