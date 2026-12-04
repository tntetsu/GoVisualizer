package main

import "fmt"

func main() {
	ch := make(chan int, 1)
	close(ch)
	fmt.Println("closed")
	select {
	case ch <- 1:
		fmt.Println("sent")
	}
}
