package main

import "fmt"

func main() {
	n := -1
	fmt.Println("make")
	c := make(chan int, n)
	fmt.Println(c == nil)
}
