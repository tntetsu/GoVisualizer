package main

import (
	"fmt"
	"runtime"
)

// close と for range：閉じたチャネルは、残った値を渡し終えると、ゼロ値と false を返す
func gen(n int, out chan<- int) {
	for i := 1; i <= n; i++ {
		fmt.Println("gen", i)
		out <- i * i
	}
	close(out)
	fmt.Println("gen closed")
}

func main() {
	ch := make(chan int)
	go gen(3, ch)
	for v := range ch {
		fmt.Println("got", v)
	}
	v, ok := <-ch
	fmt.Println("after close", v, ok)

	// バッファに残った値は、閉じたあとも受け取れる
	buf := make(chan string, 3)
	buf <- "a"
	buf <- "b"
	close(buf)
	fmt.Println(len(buf), cap(buf))
	s, ok := <-buf
	fmt.Println(s, ok)
	for s := range buf {
		fmt.Println("rest", s)
	}
	s, ok = <-buf
	fmt.Printf("%q %v\n", s, ok)

	// 待っている受け手は、close で全員起きる（起きる順は本物の closechan と同じ）
	done := make(chan struct{})
	res := make(chan string, 3)
	for w := 1; w <= 3; w++ {
		go func(id int) {
			_, ok := <-done
			res <- fmt.Sprint("worker ", id, " ", ok)
		}(w)
	}
	runtime.Gosched() // 3 つとも done で待たせる
	close(done)
	for i := 0; i < 3; i++ {
		fmt.Println(<-res)
	}

	// range の途中で break（残りはチャネルに残る）
	nums := make(chan int, 5)
	for i := 0; i < 5; i++ {
		nums <- i
	}
	close(nums)
	count := 0
	for n := range nums {
		count += n
		if count == 3 {
			break
		}
	}
	fmt.Println("count", count, len(nums))
	var p *int
	ptrs := make(chan *int)
	close(ptrs)
	p, ok = <-ptrs
	fmt.Println(p == nil, ok)
}
