package main

import (
	"fmt"
	"sync"
)

// 2 つのゴルーチンが同期なしで count を増やす（結果は 2 でも、データ競合）
func main() {
	count := 0
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			count++
		}()
	}
	wg.Wait()
	fmt.Println(count)
}
