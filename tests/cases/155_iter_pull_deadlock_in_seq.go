package main

import (
	"fmt"
	"iter"
)

func main() {
	ch := make(chan int)
	next, stop := iter.Pull(func(yield func(int) bool) {
		yield(1)
		<-ch
	})
	defer stop()
	fmt.Println(next())
	fmt.Println(next())
}
