package main

import "fmt"

func Sum[T int8](a, b T) T { return a + b }

func main() {
	fmt.Println(Sum("a", "b"))
}
