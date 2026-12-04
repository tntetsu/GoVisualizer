package main

import (
	"fmt"
	"time"
)

// time.Sleep で待っても、同期にはならない（データ競合）
func main() {
	ready := false
	go func() {
		ready = true
	}()
	time.Sleep(10 * time.Millisecond)
	fmt.Println(ready)
}
