package main

import "fmt"

func Pick[T any](a, b T) T { return b }

func main() {
	fmt.Println(Pick(true, 1))
}
