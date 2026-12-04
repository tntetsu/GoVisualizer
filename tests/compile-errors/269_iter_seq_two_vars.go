package main

import (
	"fmt"
	"iter"
)

func Count(n int) iter.Seq[int] {
	return func(yield func(int) bool) {}
}

func main() {
	for i, v := range Count(3) {
		fmt.Println(i, v)
	}
}
