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
	var x int8 = 1
	var y int16 = 2
	fmt.Println(Pick(x, y), Pick(1, 2.5))
}
