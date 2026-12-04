package main

import "fmt"

func producer(nums chan<- int, quit <-chan bool) {
	for i := 1; ; i++ {
		select {
		case nums <- i * i:
			fmt.Println("send", i*i)
		case <-quit:
			fmt.Println("producer stops")
			close(nums)
			return
		}
	}
}

func main() {
	nums := make(chan int)
	quit := make(chan bool)
	go producer(nums, quit)
	sum := 0
	for i := 0; i < 4; i++ {
		v := <-nums
		fmt.Println("recv", v)
		sum += v
	}
	quit <- true
	for v := range nums {
		fmt.Println("left", v)
	}
	fmt.Println("sum", sum)
loop:
	for {
		select {
		case v, ok := <-nums:
			fmt.Println(v, ok)
			break loop
		}
	}
	var nilch chan int
	select {
	case nilch <- 1:
		fmt.Println("never")
	case v := <-nilch:
		fmt.Println("never", v)
	default:
		fmt.Println("nil channels are never ready")
	}
}
