package main

import "fmt"

func main() {
	var r <-chan int = make(chan int)
	close(r)
	fmt.Println(r)
}
