package main

import (
	"fmt"
	"iter"
)

type Point struct{ X, Y int }

func Count(n int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func Enumerate(words []string) iter.Seq2[int, string] {
	return func(yield func(int, string) bool) {
		for i, w := range words {
			if !yield(i, w) {
				return
			}
		}
	}
}

func Sum(seq iter.Seq[int]) int {
	total := 0
	for v := range seq {
		total += v
	}
	return total
}

func Points() iter.Seq[Point] {
	return func(yield func(Point) bool) {
		yield(Point{1, 2})
	}
}

func main() {
	for i := range Count(3) {
		fmt.Println("i =", i)
	}
	for i, w := range Enumerate([]string{"a", "b"}) {
		fmt.Println(i, w)
	}
	fmt.Println(Sum(Count(5)))
	var s iter.Seq[int] = Count(2)
	fmt.Printf("%T\n", s)
	fmt.Printf("%T\n", Enumerate(nil))
	fmt.Printf("%T\n", Points())
	var raw func(func(int) bool) = s
	fmt.Printf("%T\n", raw)
	var t iter.Seq[int] = raw
	fmt.Println(Sum(t), s == nil, t != nil)
	var z iter.Seq[string]
	fmt.Println(z == nil)
	fmt.Printf("%T %v\n", z, z == nil)
	next, stop := iter.Pull(Count(3))
	defer stop()
	v, ok := next()
	fmt.Println(v, ok)
	for p := range Points() {
		fmt.Println(p)
	}
}
