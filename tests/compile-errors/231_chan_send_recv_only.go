package main

import "fmt"

func main() {
	var r <-chan int = make(chan int)
	r <- 1
	fmt.Println(len(r))
}
