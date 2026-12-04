package main

import "fmt"

func Count(yield func(int) bool) {}

func main() {
	var f func(func(int) bool) = Count
	for x := range f {
		var s string = x
		fmt.Println(s)
	}
}
