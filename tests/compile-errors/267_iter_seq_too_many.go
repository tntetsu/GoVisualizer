package main

import (
	"fmt"
	"iter"
)

func Count(n int) iter.Seq[int] {
	return func(yield func(int) bool) {}
}

func main() {
	var s iter.Seq[int, string]
	fmt.Println(s)
}
