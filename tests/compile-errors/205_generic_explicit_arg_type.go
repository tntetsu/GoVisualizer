package main

import "fmt"

func Pick[T any](a, b T) T { return b }

func main() {
	var x int8 = 1
	fmt.Println(Pick[int](x, 1))
}
