package main

import (
	"fmt"
	"runtime"
	"sync"
)

// Mutex を持ったまま Gosched すると、ほかのゴルーチンは Lock で待つ（待ちの理由は sync.Mutex.Lock）。
// Unlock で待っていた相手が動けるようになる
func main() {
	var mu sync.Mutex
	var wg sync.WaitGroup
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			mu.Lock()
			fmt.Println("lock", id)
			runtime.Gosched()
			fmt.Println("unlock", id)
			mu.Unlock()
		}(i)
	}
	wg.Wait()
	fmt.Println("done")
}
