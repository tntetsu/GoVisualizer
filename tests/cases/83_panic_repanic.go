package main

import (
	"errors"
	"fmt"
)

// recover した値で、もう一度 panic する（本物は panic: … [recovered, repanicked]）
func inner() {
	defer func() {
		r := recover()
		fmt.Println("inner:", r)
		panic(r)
	}()
	panic(errors.New("bad input"))
}

func main() {
	defer fmt.Println("main: defer")
	defer func() {
		r := recover()
		fmt.Println("main:", r)
		panic(r)
	}()
	inner()
}
