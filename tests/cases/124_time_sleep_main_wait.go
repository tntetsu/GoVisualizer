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
	// 間は 50ms 以上あける（5ms の差では、込んだマシンで a 3 と b 1 の順が変わる。HAR-015 の追記）
	go tick("a", 3, 100*time.Millisecond)
	go tick("b", 2, 250*time.Millisecond)
	time.Sleep(1000 * time.Millisecond)
	fmt.Println("main done")
}
