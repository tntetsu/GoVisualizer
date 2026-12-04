package main

import (
	"fmt"
	"sync"
)

// 同じスライスの変数に append する（変数の読み書きが競合）
func main() {
	var list []int
	var wg sync.WaitGroup
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			list = append(list, i)
		}()
	}
	wg.Wait()
	fmt.Println(len(list))
}
