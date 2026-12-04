package main

import (
	"fmt"
	"iter"
	"runtime"
)

func Count(yield func(int) bool) {
	for i := 0; i < 3; i++ {
		if !yield(i) {
			return
		}
	}
}

func main() {
	fmt.Println(runtime.NumGoroutine())
	next, stop := iter.Pull(Count)
	fmt.Println(runtime.NumGoroutine())
	v, _ := next()
	fmt.Println(v, runtime.NumGoroutine())
	stop()
	fmt.Println(runtime.NumGoroutine())
	n2, _ := iter.Pull(Count)
	n2()
	fmt.Println(runtime.NumGoroutine())
}
