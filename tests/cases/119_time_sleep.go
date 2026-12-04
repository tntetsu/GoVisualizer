package main

import (
	"fmt"
	"time"
)

func worker(name string, d time.Duration, done chan<- string) {
	time.Sleep(d)
	fmt.Println(name, "woke after", d)
	done <- name
}

func main() {
	done := make(chan string)
	go worker("slow", 30*time.Millisecond, done)
	go worker("fast", 10*time.Millisecond, done)
	go worker("middle", 20*time.Millisecond, done)
	for i := 0; i < 3; i++ {
		fmt.Println("done:", <-done)
	}
	var d time.Duration = 1500 * time.Millisecond
	fmt.Println(d, time.Second, 2*time.Minute+3*time.Second, time.Hour, time.Microsecond*7, time.Nanosecond, time.Duration(0))
	fmt.Println(d.Seconds(), d.Milliseconds(), int64(d))
	fmt.Printf("%v %d %T\n", d, d, d)
	time.Sleep(0)
	time.Sleep(-time.Second)
	fmt.Println("end")
}
