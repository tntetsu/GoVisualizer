/**
 * golist.js — 本物の Go の container/list（src/container/list/list.go）を 1 行ずつ写したもの（ADR-015）
 *
 * 値は本物と同じ形の構造体：list.Element は next・prev・list・Value、list.List は番兵の root（値として中にある Element）と len。
 * 要素は番兵を含めて輪になり、端の要素の next・prev は &l.root を指す。ポインタは values.js の形（箱を指す ptrTo）で、
 * 同じ場所かは samePtr で比べる。中の関数（insert・remove・move・lazyInit）はコールスタックに出さない（goheap.js と同じ）。
 * nil のポインタの指す先を読むと、本物と同じく nil の参照の panic（list.go の中で読む所と同じ所で起きる）。
 * 元のソースは Copyright 2009 The Go Authors（BSD-3-Clause。配布物の先頭のライセンスの表示に書く。ADR-014 決定 5）
 */
import { makeStruct, ptrTo, ptrLoad, samePtr } from './values.js';
import { noteHeapWrite } from 'js-interpreter/core';

/**
 * 写した list.go の動き。types は { element, list }（packages.js の型）、nilPanic() は nil の参照の panic を作る関数
 */
export function listOps(types, nilPanic) {
  const box = (p) => { if (p === null) throw nilPanic(); return ptrLoad(p); };
  const get = (p, f) => box(p).fields[f];
  const set = (p, f, v) => { const b = box(p); noteHeapWrite(); b.fields[f] = v; };
  const root = (l) => ptrTo(box(l).fields.root);   // &l.root
  const eq = (a, b) => samePtr(a, b);

  // ── Element ──
  function next(e) {
    const p = get(e, 'next');
    if (get(e, 'list') !== null && !eq(p, root(get(e, 'list')))) return p;
    return null;
  }
  function prev(e) {
    const p = get(e, 'prev');
    if (get(e, 'list') !== null && !eq(p, root(get(e, 'list')))) return p;
    return null;
  }

  // ── List ──
  function init(l) {
    set(root(l), 'next', root(l));
    set(root(l), 'prev', root(l));
    set(l, 'len', 0);
    return l;
  }
  function newList() {
    const b = makeStruct(types.list);
    b.__g.heap = true;
    return init(ptrTo(b));
  }
  const len = (l) => get(l, 'len');
  function front(l) {
    if (get(l, 'len') === 0) return null;
    return get(root(l), 'next');
  }
  function back(l) {
    if (get(l, 'len') === 0) return null;
    return get(root(l), 'prev');
  }
  function lazyInit(l) {
    if (get(root(l), 'next') === null) init(l);
  }
  function insert(l, e, at) {
    set(e, 'prev', at);
    set(e, 'next', get(at, 'next'));
    set(get(e, 'prev'), 'next', e);
    set(get(e, 'next'), 'prev', e);
    set(e, 'list', l);
    set(l, 'len', get(l, 'len') + 1);
    return e;
  }
  function insertValue(l, v, at) {
    const b = makeStruct(types.element, { Value: v });
    b.__g.heap = true;
    return insert(l, ptrTo(b), at);
  }
  function remove(l, e) {
    set(get(e, 'prev'), 'next', get(e, 'next'));
    set(get(e, 'next'), 'prev', get(e, 'prev'));
    set(e, 'next', null);
    set(e, 'prev', null);
    set(e, 'list', null);
    set(l, 'len', get(l, 'len') - 1);
  }
  function move(l, e, at) {
    if (eq(e, at)) return;
    set(get(e, 'prev'), 'next', get(e, 'next'));
    set(get(e, 'next'), 'prev', get(e, 'prev'));
    set(e, 'prev', at);
    set(e, 'next', get(at, 'next'));
    set(get(e, 'prev'), 'next', e);
    set(get(e, 'next'), 'prev', e);
  }
  function removeElem(l, e) {
    if (eq(get(e, 'list'), l)) remove(l, e);
    return get(e, 'Value');
  }
  function pushFront(l, v) {
    lazyInit(l);
    return insertValue(l, v, root(l));
  }
  function pushBack(l, v) {
    lazyInit(l);
    return insertValue(l, v, get(root(l), 'prev'));
  }
  function insertBefore(l, v, mark) {
    if (!eq(get(mark, 'list'), l)) return null;
    return insertValue(l, v, get(mark, 'prev'));
  }
  function insertAfter(l, v, mark) {
    if (!eq(get(mark, 'list'), l)) return null;
    return insertValue(l, v, mark);
  }
  function moveToFront(l, e) {
    if (!eq(get(e, 'list'), l) || eq(get(root(l), 'next'), e)) return;
    move(l, e, root(l));
  }
  function moveToBack(l, e) {
    if (!eq(get(e, 'list'), l) || eq(get(root(l), 'prev'), e)) return;
    move(l, e, get(root(l), 'prev'));
  }
  function moveBefore(l, e, mark) {
    if (!eq(get(e, 'list'), l) || eq(e, mark) || !eq(get(mark, 'list'), l)) return;
    move(l, e, get(mark, 'prev'));
  }
  function moveAfter(l, e, mark) {
    if (!eq(get(e, 'list'), l) || eq(e, mark) || !eq(get(mark, 'list'), l)) return;
    move(l, e, mark);
  }
  function pushBackList(l, other) {
    lazyInit(l);
    for (let i = len(other), e = front(other); i > 0; i--, e = next(e)) insertValue(l, get(e, 'Value'), get(root(l), 'prev'));
  }
  function pushFrontList(l, other) {
    lazyInit(l);
    for (let i = len(other), e = back(other); i > 0; i--, e = prev(e)) insertValue(l, get(e, 'Value'), root(l));
  }

  return {
    New: newList,
    'Element.Next': next, 'Element.Prev': prev,
    'List.Init': init, 'List.Len': len, 'List.Front': front, 'List.Back': back, 'List.Remove': removeElem,
    'List.PushFront': pushFront, 'List.PushBack': pushBack, 'List.InsertBefore': insertBefore, 'List.InsertAfter': insertAfter,
    'List.MoveToFront': moveToFront, 'List.MoveToBack': moveToBack, 'List.MoveBefore': moveBefore, 'List.MoveAfter': moveAfter,
    'List.PushBackList': pushBackList, 'List.PushFrontList': pushFrontList,
  };
}
