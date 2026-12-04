package main

import (
	"fmt"
	"time"
)

func tick(name string, n int, d time.Duration) {
	for i := 1; i <= n; i++ {
		time.Sleep(d)
		fmt.Println(name, i)
	}
}

func main() {
	go tick("a", 3, 10*time.Millisecond)
	go tick("b", 2, 25*time.Millisecond)
	time.Sleep(100 * time.Millisecond)
	fmt.Println("main done")
}
