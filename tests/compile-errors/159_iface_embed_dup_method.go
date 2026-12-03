package main

import "fmt"

type A interface {
	M()
}

type B interface {
	A
	M()
	N()
}

type T struct{}

func (T) N() {}

func main() {
	var b B = T{}
	fmt.Println(b)
}
