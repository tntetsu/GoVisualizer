package main

import "fmt"

type Stack[T any] struct {
	items []T
}

func (s *Stack[T]) Push(v T) {
	s.items = append(s.items, v)
}

func (s *Stack[T]) Pop() (T, bool) {
	var zero T
	if len(s.items) == 0 {
		return zero, false
	}
	v := s.items[len(s.items)-1]
	s.items = s.items[:len(s.items)-1]
	return v, true
}

func (s Stack[T]) Len() int {
	return len(s.items)
}

type Pair[K comparable, V any] struct {
	Key   K
	Value V
}

func (p Pair[K, V]) String2() string {
	return fmt.Sprint(p.Key, "=", p.Value)
}

func MakePair[K comparable, V any](k K, v V) Pair[K, V] {
	return Pair[K, V]{Key: k, Value: v}
}

type Number interface {
	~int | ~float64
}

func Convert[T Number](x int) T {
	return T(x)
}

type List[T any] []T

func main() {
	s := &Stack[string]{}
	s.Push("a")
	s.Push("b")
	fmt.Println(s.Len())
	v, ok := s.Pop()
	fmt.Println(v, ok)
	fmt.Printf("%v %T\n", *s, *s)

	var is Stack[int]
	is.Push(3)
	fmt.Printf("%v %+v %T\n", is, is, is)
	var e Stack[float64]
	z, ok2 := e.Pop()
	fmt.Println(z, ok2)

	p := Pair[string, int]{"x", 1}
	fmt.Printf("%v %+v %T\n", p, p, p)
	fmt.Println(p.String2())
	q := MakePair("y", 2.5)
	fmt.Printf("%T %v\n", q, q)
	fmt.Println(Convert[float64](3) / 2)
	fmt.Println(Convert[int](3) / 2)
	var l List[int] = List[int]{1, 2}
	fmt.Printf("%T %v\n", l, l)
	ps := []Pair[string, bool]{{"a", true}}
	fmt.Printf("%T %v\n", ps, ps)
	fmt.Printf("%T\n", &is)
}

type Node[T any] struct {
	val  T
	next *Node[T]
}

type LinkedList[T any] struct {
	head *Node[T]
	size int
}

func (l *LinkedList[T]) Add(v T) {
	l.head = &Node[T]{val: v, next: l.head}
	l.size++
}

func (l *LinkedList[T]) Each(f func(T)) {
	for n := l.head; n != nil; n = n.next {
		f(n.val)
	}
}

func Swap[K comparable, V comparable](p Pair[K, V]) Pair[V, K] {
	return Pair[V, K]{Key: p.Value, Value: p.Key}
}

func init() {
	var l LinkedList[int]
	l.Add(1)
	l.Add(2)
	l.Each(func(v int) { fmt.Print(v, " ") })
	fmt.Println(l.size)
	fmt.Printf("%+v\n", Swap(Pair[string, int]{"k", 9}))
	fmt.Printf("%T\n", Swap(Pair[string, int]{"k", 9}))
}
