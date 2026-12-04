package main

import (
	"fmt"
	"iter"
)

func Filter[V any](seq iter.Seq[V], keep func(V) bool) iter.Seq[V] {
	return func(yield func(V) bool) {
		for v := range seq {
			if keep(v) && !yield(v) {
				return
			}
		}
	}
}

func Count(n int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func main() {
	f := func(yield func(int) bool) { yield(7) }
	s := iter.Seq[int](f)
	fmt.Printf("%T\n", s)
	for v := range Filter(Count(6), func(x int) bool { return x%2 == 0 }) {
		fmt.Println(v)
	}
	evens := Filter[int](Count(4), func(x int) bool { return x > 1 })
	fmt.Printf("%T\n", evens)
	for v := range evens {
		fmt.Println(v)
		break
	}
}
