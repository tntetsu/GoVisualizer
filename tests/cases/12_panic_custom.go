package main

import "fmt"

func check(n int) {
	if n > 2 {
		panic(fmt.Sprintf("too big: %d", n))
	}
	fmt.Println("ok", n)
}

func main() {
	defer fmt.Println("deferred runs")
	for i := 0; i < 5; i++ {
		check(i)
	}
}
