package main

import "fmt"

// バッファのないチャネルで生産者と消費者（本物の GOMAXPROCS=1 の順）
func producer(ch chan<- int, n int) {
	for i := 0; i < n; i++ {
		fmt.Println("send", i)
		ch <- i
	}
}

func main() {
	ch := make(chan int)
	go producer(ch, 3)
	for i := 0; i < 3; i++ {
		v := <-ch
		fmt.Println("recv", v)
	}

	// 受け手が先に待つ・送り手が先に待つ
	done := make(chan string)
	go func() {
		done <- "hello"
		fmt.Println("sent hello")
	}()
	fmt.Println(<-done)

	results := make(chan int)
	for w := 1; w <= 3; w++ {
		go func(id int) {
			results <- id * 10
		}(w)
	}
	sum := 0
	for i := 0; i < 3; i++ {
		r := <-results
		fmt.Println("result", r)
		sum += r
	}
	fmt.Println("sum", sum)

	// 受け取った値を捨てる・ok 付き
	ping := make(chan bool)
	go func() { ping <- true }()
	<-ping
	go func() { ping <- false }()
	b, ok := <-ping
	fmt.Println(b, ok)
}
