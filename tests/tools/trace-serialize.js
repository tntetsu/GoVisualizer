/**
 * trace-serialize.js — TraceEvent を、1 つのイベントの中の同一性の形まで含めて文字列にする（比べるテスト用）
 *
 * 同じ物が 2 度目に出たら「@番号」と書くので、「同じ配列を指す 2 つの変数が、同じ写しを指す」ことまで比べられる。
 * 配列の添字でないプロパティ（Go の __g など）も書く。JSON.stringify はこれらを落とす。
 * 配列・ただの物でない物（スコープなど。clone が参照のまま残す）は、中に入らず「同じ物か」だけを書く
 */
export function serializeEvent(ev) {
  const ids = new Map();
  const out = (v) => {
    if (v === undefined) return 'u';
    if (typeof v === 'bigint') return `${v}n`;
    if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v);
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (ids.has(v)) return `@${ids.get(v)}`;
    ids.set(v, ids.size);
    const proto = Object.getPrototypeOf(v);
    const tag = Array.isArray(v) ? 'A' : proto === Object.prototype || proto === null ? 'O' : null;
    // 写しの対象でない物（スコープなど、clone が参照のまま残すもの）は中に入らない（同じ物かだけを比べる）
    if (!tag) return `${proto?.constructor?.name ?? 'N'}#${ids.get(v)}`;
    return `${tag}#${ids.get(v)}{${Object.keys(v).map(k => `${k}:${out(v[k])}`).join(',')}}`;
  };
  return out(ev);
}
