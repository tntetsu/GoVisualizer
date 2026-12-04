package main

import "fmt"

func forever() int {
	select {}
}

func f(ch chan int) int {
	select {
	case v := <-ch:
		return v
	case ch <- 1:
		return 2
	}
}

func g(ch chan int) int {
	select {
	case v := <-ch:
		if v > 0 {
			break
		}
		return v
	}
}

func main() {
	fmt.Println(f(nil), forever(), g(nil))
}
