package main

import (
	"fmt"
	"time"
)

func slow(ch chan<- string, d time.Duration) {
	time.Sleep(d)
	ch <- fmt.Sprint("result after ", d)
}

func main() {
	ch := make(chan string)
	go slow(ch, 50*time.Millisecond)
	select {
	case r := <-ch:
		fmt.Println(r)
	case <-time.After(20 * time.Millisecond):
		fmt.Println("timeout")
	}
	ch2 := make(chan string)
	go slow(ch2, 10*time.Millisecond)
	select {
	case r := <-ch2:
		fmt.Println(r)
	case <-time.After(100 * time.Millisecond):
		fmt.Println("timeout")
	}
	timer := time.After(25 * time.Millisecond)
	for i := 0; ; i++ {
		select {
		case <-timer:
			fmt.Println("stop at", i)
			return
		default:
			time.Sleep(10 * time.Millisecond)
		}
	}
}
