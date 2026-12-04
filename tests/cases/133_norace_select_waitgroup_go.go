package main

import (
	"fmt"
	"sync"
	"time"
)

// select で受け取った後・Mutex の中・wg.Go の Wait の後は、先に起きたことが決まっている
func main() {
	n := 0
	p := &n
	done := make(chan bool)
	go func() {
		*p = 5
		done <- true
	}()
	select {
	case <-done:
		fmt.Println("done", *p)
	case <-time.After(time.Second):
		fmt.Println("timeout")
	}

	nums := []int{0, 0}
	var mu sync.Mutex
	var wg sync.WaitGroup
	for i := 1; i <= 2; i++ {
		wg.Go(func() {
			mu.Lock()
			nums[0] += i
			mu.Unlock()
		})
	}
	wg.Wait()
	fmt.Println(nums)
}
