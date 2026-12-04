package main

import (
	"fmt"
	"iter"
)

func Count(n int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func Doubled(src iter.Seq[int]) iter.Seq[int] {
	return func(yield func(int) bool) {
		next, stop := iter.Pull(src)
		defer stop()
		for {
			v, ok := next()
			if !ok {
				return
			}
			if !yield(v * 2) {
				return
			}
		}
	}
}

func main() {
	next, stop := iter.Pull(Doubled(Count(3)))
	defer stop()
	for {
		v, ok := next()
		if !ok {
			break
		}
		fmt.Println(v)
	}
	var s iter.Seq[int] = Count(2)
	n2, s2 := iter.Pull(s)
	x, ok := n2()
	fmt.Println(x, ok)
	s2()
	fmt.Printf("%T\n", s)
}
