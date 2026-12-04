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
	defer func() { fmt.Println("recovered:", recover()) }()
	next, stop := iter.Pull(Boom)
	defer stop()
	fmt.Println(next())
	fmt.Println(next())
}
