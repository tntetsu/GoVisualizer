package main

import (
	"fmt"
	"sync"
)

type Counter struct {
	n int
}

func (c *Counter) Inc() {
	c.n++
}

// ポインタのレシーバーのメソッドで、同期なしにフィールドを書く
func main() {
	c := &Counter{}
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c.Inc()
		}()
	}
	wg.Wait()
	fmt.Println(c.n)
}
