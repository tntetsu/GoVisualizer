package main

import "fmt"

type Animal interface {
	Sound() string
	Legs() int
}

type Fish struct{}

func main() {
	var a Animal = Fish{}
	fmt.Println(a)
}
