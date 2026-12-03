package main

import "fmt"

func Dbl[T ~int8](a T) T { return a * 2 }

func main() {
	fmt.Println(Dbl(300))
}
