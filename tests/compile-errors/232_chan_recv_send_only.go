package main

import "fmt"

func main() {
	var s chan<- int = make(chan int)
	x := <-s
	fmt.Println(x)
}
