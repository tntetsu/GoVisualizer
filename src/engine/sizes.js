/**
 * sizes.js — 型の大きさと、append で容量が伸びるときの大きさ（本物の Go のランタイムと同じ。ADR-002）
 *
 * cap(s) は本物と同じ値を見せる（スライスの教育の中心。開発計画書 1 節）。append で容量が足りないとき、本物は
 * nextslicecap で新しい容量を決め、メモリの割り当ての大きさの区分（サイズクラス）に切り上げる
 * （runtime/slice.go の growslice・runtime/msize.go の roundupsize。Go 1.27）。
 */
import { under } from './types.js';

/** 型の大きさ（バイト。amd64） */
export function sizeof(t) {
  const u = under(t);
  switch (u.kind) {
    case 'basic':
      if (u.cls === 'string') return 16;
      if (u.cls === 'bool') return 1;
      return u.bits / 8;
    case 'pointer': case 'map': case 'func': return 8;
    case 'slice': return 24;
    case 'iface': return 16;
    case 'array': return u.len * sizeof(u.elem);
    case 'struct': {
      let off = 0, maxAlign = 1;
      for (const f of u.fields) {
        const a = alignof(f.type);
        maxAlign = Math.max(maxAlign, a);
        off = Math.ceil(off / a) * a + sizeof(f.type);
      }
      return Math.ceil(off / maxAlign) * maxAlign;
    }
  }
  return 8;
}

export function alignof(t) {
  const u = under(t);
  switch (u.kind) {
    case 'basic':
      if (u.cls === 'string') return 8;
      if (u.cls === 'bool') return 1;
      return u.bits / 8;
    case 'array': return alignof(u.elem);
    case 'struct': return Math.max(1, ...u.fields.map(f => alignof(f.type)));
  }
  return 8;
}

/** 型がポインタを含むか（含まなければ noscan。割り当ての大きさの切り上げ方が変わる） */
export function hasPointers(t) {
  const u = under(t);
  switch (u.kind) {
    case 'basic': return u.cls === 'string';
    case 'array': return u.len > 0 && hasPointers(u.elem);
    case 'struct': return u.fields.some(f => hasPointers(f.type));
  }
  return true;
}

// runtime/sizeclasses.go の class_to_size
const CLASS_TO_SIZE = [0, 8, 16, 24, 32, 48, 64, 80, 96, 112, 128, 144, 160, 176, 192, 208, 224, 240, 256, 288, 320, 352, 384, 416, 448,
  480, 512, 576, 640, 704, 768, 896, 1024, 1152, 1280, 1408, 1536, 1792, 2048, 2304, 2688, 3072, 3200, 3456, 4096, 4864, 5376, 6144,
  6528, 6784, 6912, 8192, 9472, 9728, 10240, 10880, 12288, 13568, 14336, 16384, 18432, 19072, 20480, 21760, 24576, 27264, 28672, 32768];
const MAX_SMALL = 32768, HEADER = 8, PAGE = 8192, MIN_FOR_HEADER = 512;

/** runtime.roundupsize */
export function roundupsize(size, noscan) {
  let req = size;
  if (req <= MAX_SMALL - HEADER) {
    if (!noscan && req > MIN_FOR_HEADER) req += HEADER;
    const cls = CLASS_TO_SIZE.find(c => c >= req);
    return cls - (req - size);
  }
  return Math.ceil(req / PAGE) * PAGE;
}

/** runtime.nextslicecap */
function nextslicecap(newLen, oldCap) {
  const doublecap = oldCap * 2;
  if (newLen > doublecap) return newLen;
  const threshold = 256;
  if (oldCap < threshold) return doublecap;
  let newcap = oldCap;
  for (;;) {
    newcap += (newcap + 3 * threshold) >> 2;
    if (newcap >= newLen) break;
  }
  return newcap;
}

/** append で容量が足りないときの新しい容量（runtime.growslice） */
export function growCap(newLen, oldCap, elemType) {
  const size = sizeof(elemType);
  const newcap = nextslicecap(newLen, oldCap);
  if (size === 0) return newcap;
  const mem = roundupsize(newcap * size, !hasPointers(elemType));
  return Math.floor(mem / size);
}
