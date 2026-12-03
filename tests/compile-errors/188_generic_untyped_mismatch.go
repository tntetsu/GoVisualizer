package main

import "fmt"

func Pick[T any](a, b T) T {
	return a
}

func Zero[T any]() T {
	var z T
	return z
}

func main() {
	fmt.Println(Pick(1, "a"), Zero[int]())
}
