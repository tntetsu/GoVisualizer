package main

import "fmt"

type Stringer interface {
	String() string
}

type P struct{}

func (P) String() string { return "p" }

func main() {
	f := Stringer.String
	fmt.Println(f(P{}))
	var s Stringer
	fmt.Println(f(s))
}
