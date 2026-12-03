package main

import "fmt"

func Has[T comparable](xs []T, v T) bool { return false }

func main() {
	fmt.Println(Has([]int{1}, "a"))
}
