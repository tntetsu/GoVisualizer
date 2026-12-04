package main

import "fmt"

func main() {
	a := make(chan int)
	b := make(chan string)
	fmt.Println("waiting")
	select {
	case v := <-a:
		fmt.Println(v)
	case b <- "hi":
		fmt.Println("sent")
	}
}
