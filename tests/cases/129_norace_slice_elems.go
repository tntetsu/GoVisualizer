package main

import (
	"fmt"
	"sync"
)

// それぞれのゴルーチンが別の要素に書く（同じ場所ではないので、競合ではない）
func main() {
	squares := make([]int, 4)
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			squares[i] = i * i
		}()
	}
	wg.Wait()
	fmt.Println(squares)
}
