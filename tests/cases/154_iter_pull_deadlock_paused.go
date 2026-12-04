package main

import (
	"fmt"
	"iter"
)

func Count(yield func(int) bool) {
	for i := 0; i < 3; i++ {
		if !yield(i) {
			return
		}
	}
}

func main() {
	next, _ := iter.Pull(Count)
	v, ok := next()
	fmt.Println(v, ok)
	ch := make(chan int)
	<-ch
}
