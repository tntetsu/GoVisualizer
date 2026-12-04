package main

import (
	"fmt"
	"sync"
)

// バッファのあるチャネルで結果を集める・WaitGroup の Wait の後で読む
func main() {
	results := make(chan int, 3)
	total := 0
	var wg sync.WaitGroup
	for i := 1; i <= 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results <- i * 10
		}()
	}
	wg.Wait()
	close(results)
	for v := range results {
		total += v
	}
	fmt.Println(total)
}
