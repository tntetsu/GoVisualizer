package main

import "fmt"

func Pair[A, B any](a A, b B) string { return "" }

func main() {
	fmt.Println(Pair[int](1.5, 2))
}
