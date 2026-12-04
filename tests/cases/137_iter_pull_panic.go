package main

import (
	"fmt"
	"iter"
)

func Boom(yield func(int) bool) {
	yield(1)
	panic("boom")
}

func main() {
	next, _ := iter.Pull(Boom)
	fmt.Println(next())
	fmt.Println(next())
}
