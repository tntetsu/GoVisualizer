// container/list（ADR-015）：すべてのメソッド。ゼロ値のリスト、別のリストの要素・取り除いた要素を渡したとき（何もしない）、
// 自分自身を PushBackList に渡したとき、Init で空にする、後ろから Prev でたどる
package main

import (
	"container/list"
	"fmt"
)

func show(name string, l *list.List) {
	fmt.Print(name, ":")
	for e := l.Front(); e != nil; e = e.Next() {
		fmt.Print(" ", e.Value)
	}
	fmt.Println(" len", l.Len())
}

func main() {
	var l list.List
	fmt.Println(l.Len(), l.Front() == nil, l.Back() == nil)
	a := l.PushBack("a")
	c := l.PushBack("c")
	b := l.InsertBefore("b", c)
	l.InsertAfter("d", c)
	l.PushFront("z")
	show("l", &l)

	l.MoveToBack(a)
	l.MoveToFront(c)
	l.MoveBefore(a, b)
	l.MoveAfter(b, c)
	show("moved", &l)

	other := list.New()
	x := other.PushBack("x")
	fmt.Println(l.InsertBefore("no", x) == nil, l.InsertAfter("no", x) == nil)
	l.MoveToFront(x)
	l.MoveBefore(a, x)
	show("same", &l)

	fmt.Println(l.Remove(a), a.Next() == nil, a.Prev() == nil)
	fmt.Println(l.Remove(a), l.Len())
	l.MoveToFront(a)
	show("removed", &l)

	l.PushBackList(&l)
	show("twice", &l)
	other.PushFrontList(&l)
	show("other", other)

	for e := l.Back(); e != nil; e = e.Prev() {
		fmt.Print(e.Value, " ")
	}
	fmt.Println()

	n := 0
	var next *list.Element
	for e := l.Front(); e != nil; e = next {
		next = e.Next()
		if e.Value == "c" {
			l.Remove(e)
			n++
		}
	}
	show("no c", &l)

	l.Init()
	show("init", &l)
	l.PushBack(1)
	l.Front().Value = l.Front().Value.(int) + 41
	show("again", &l)
	fmt.Printf("%T %T %d\n", l.Front(), other, n)
}
