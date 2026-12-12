// container/list（ADR-015）：LRU キャッシュ。map のキーから要素を引き、使った要素を MoveToFront、あふれたら Back を取り除く
package main

import (
	"container/list"
	"fmt"
)

type entry struct {
	key, value int
}

type LRU struct {
	cap   int
	order *list.List
	items map[int]*list.Element
}

func NewLRU(cap int) *LRU {
	return &LRU{cap: cap, order: list.New(), items: map[int]*list.Element{}}
}

func (c *LRU) Get(key int) (int, bool) {
	if e, ok := c.items[key]; ok {
		c.order.MoveToFront(e)
		return e.Value.(*entry).value, true
	}
	return 0, false
}

func (c *LRU) Put(key, value int) {
	if e, ok := c.items[key]; ok {
		e.Value.(*entry).value = value
		c.order.MoveToFront(e)
		return
	}
	c.items[key] = c.order.PushFront(&entry{key, value})
	if c.order.Len() > c.cap {
		last := c.order.Back()
		c.order.Remove(last)
		delete(c.items, last.Value.(*entry).key)
	}
}

func main() {
	c := NewLRU(2)
	c.Put(1, 10)
	c.Put(2, 20)
	v, ok := c.Get(1)
	fmt.Println(v, ok)
	c.Put(3, 30)
	_, ok = c.Get(2)
	fmt.Println(ok)
	c.Put(1, 11)
	c.Put(4, 40)
	for e := c.order.Front(); e != nil; e = e.Next() {
		en := e.Value.(*entry)
		fmt.Println(en.key, en.value)
	}
	fmt.Println(len(c.items))
}
