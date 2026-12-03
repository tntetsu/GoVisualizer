package main

import "fmt"

func Show[T any](a T, b U) {
	fmt.Println(a, b)
}

func main() {
	fmt.Println("hi")
}
