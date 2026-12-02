package main

import (
	"fmt"
	"strings"
)

func try(n int) {
	defer func() {
		r := recover()
		fmt.Printf("%T %v\n", r, r)
		_, isErr := r.(error)
		fmt.Println(isErr)
	}()
	fmt.Println(strings.Repeat("ab", n))
}

func main() {
	try(2)
	try(-1)
	n := -3
	fmt.Println(strings.Repeat("x", n))
}
