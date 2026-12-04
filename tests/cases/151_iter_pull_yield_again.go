package main

import (
	"fmt"
	"iter"
)

var saved func(int) bool

func Leak(yield func(int) bool) {
	saved = yield
	yield(1)
	yield(2)
}

func main() {
	next, stop := iter.Pull(Leak)
	defer stop()
	v, ok := next()
	fmt.Println(v, ok)
	saved(5)
	fmt.Println("unreachable")
}
