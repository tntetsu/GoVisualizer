package main

type Number interface{ ~int | ~float64 }

var x Number

func L[T comparable](a T) {
	var c comparable
	_ = c
}

func main() { L(1) }
