package main

import "fmt"

func main() {
	c := make(chan int, 1)
	c <- "a"
	fmt.Println(len(c))
}
