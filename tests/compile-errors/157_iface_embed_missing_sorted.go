package main

import "fmt"

type Stringer interface {
	String() string
}

type Named interface {
	Stringer
	Name() string
}

type Cat struct{}

func main() {
	var n Named = Cat{}
	fmt.Println(n)
}
