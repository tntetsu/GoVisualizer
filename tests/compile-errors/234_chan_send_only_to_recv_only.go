package main

import "fmt"

func main() {
	var s chan<- int = make(chan int)
	var r <-chan int = s
	fmt.Println(r)
}
