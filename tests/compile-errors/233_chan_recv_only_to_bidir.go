package main

import "fmt"

func main() {
	var r <-chan int
	var c chan int = r
	fmt.Println(c)
}
