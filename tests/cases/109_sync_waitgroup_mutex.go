package main

import (
	"fmt"
	"sync"
)

// WaitGroup：全員が Done するまで main が待つ。本物の GOMAXPROCS=1 では、最後に作ったゴルーチンが次に動く席に入るので
// worker 4 が先に動き、あとは作った順（0 1 2 3）
func worker(id int, wg *sync.WaitGroup) {
	defer wg.Done()
	fmt.Println("worker", id)
}

func main() {
	var wg sync.WaitGroup
	for i := 0; i < 5; i++ {
		wg.Add(1)
		go worker(i, &wg)
	}
	wg.Wait()
	fmt.Println("all done")

	// Go（Go 1.25 から）：Add(1) と go と Done をまとめたもの
	var wg2 sync.WaitGroup
	for i := 0; i < 3; i++ {
		wg2.Go(func() {
			fmt.Println("task", i)
		})
	}
	wg2.Wait()

	// Mutex：数を守る
	var mu sync.Mutex
	count := 0
	var wg3 sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg3.Add(1)
		go func() {
			defer wg3.Done()
			for j := 0; j < 3; j++ {
				mu.Lock()
				count++
				mu.Unlock()
			}
		}()
	}
	wg3.Wait()
	fmt.Println("count", count)
}
