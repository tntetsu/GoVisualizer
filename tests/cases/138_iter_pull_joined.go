package main

import (
	"fmt"
	"iter"
)

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func use(next func() (int, bool)) int {
	v, _ := next()
	return v * 10
}

func main() {
	next, stop := iter.Pull(Count(3))
	a := use(next)
	b, ok := next()
	fmt.Println(a, b, ok)
	stop()
}
