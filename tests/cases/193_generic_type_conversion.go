package main

import "fmt"

type Box[V any] struct{ v V }

func main() {
	fmt.Println(Box[int](Box[int]{3}).v)
}
