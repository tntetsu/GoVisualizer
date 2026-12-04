package main

import (
	"fmt"
	"runtime"
	"sync"
)

// Unlock で起こされたゴルーチンは、動く前にロックを取られていると、もう一度待つ（列の先頭で）。
// 本物の Mutex は、起こした相手に直接は渡さない（ふつうの形。1 ms 以上待つと渡す形に変わるが、この例は待たない）
// 同期で決まらない順を含む（本物でもマシンが込むと got の行の位置が変わり、CI で落ちた）ので _anyorder（HAR-015）
func main() {
	var mu sync.Mutex
	var wg sync.WaitGroup
	mu.Lock()
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			mu.Lock()
			fmt.Println("got", id)
			mu.Unlock()
		}(i)
	}
	runtime.Gosched()
	for k := 0; k < 3; k++ {
		mu.Unlock()
		fmt.Println("main unlocked", k)
		mu.Lock()
		fmt.Println("main locked", k)
		runtime.Gosched()
	}
	mu.Unlock()
	wg.Wait()
	fmt.Println("done")
}
