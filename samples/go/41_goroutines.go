// ゴルーチン：go 文で、関数を別の流れ（ゴルーチン）として動かします。
// sync.WaitGroup で全員の終わりを待ち、sync.Mutex で共有の変数を 1 人ずつ書き換えます。
// コールスタックでは、流れごとに呼び出しが分かれて見えます。

package main

import (
	"fmt"
	"sync"
)

var (
	mu    sync.Mutex
	total int
)

// worker は 1 から n までを足して、共有の total に加えます
func worker(id int, n int, wg *sync.WaitGroup) {
	defer wg.Done()
	sum := 0
	for i := 1; i <= n; i++ {
		sum += i
	}
	mu.Lock()
	total += sum
	mu.Unlock()
	fmt.Println("worker", id, "sum", sum)
}

func main() {
	var wg sync.WaitGroup
	for id := 1; id <= 3; id++ {
		wg.Add(1)
		go worker(id, id*2, &wg)
	}
	fmt.Println("started 3 workers")
	wg.Wait()
	fmt.Println("total", total)
}
