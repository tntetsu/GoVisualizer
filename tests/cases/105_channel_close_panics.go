package main

import "fmt"

// 閉じたチャネルへの送信・2 回の close・nil の close はパニック（recover で文面を見る）
func try(name string, f func()) {
	defer func() {
		fmt.Println(name, recover())
	}()
	f()
}

func main() {
	ch := make(chan int, 1)
	close(ch)
	try("send", func() { ch <- 1 })
	try("close", func() { close(ch) })
	var n chan int
	try("nil", func() { close(n) })

	// 送り手が待っている間に close すると、送り手の側でパニック
	c := make(chan int)
	go func() {
		defer func() { fmt.Println("sender:", recover()) }()
		c <- 1
	}()
	fmt.Println("before close")
	close(c)
	v, ok := <-c
	fmt.Println(v, ok)
	done := make(chan bool)
	go func() { done <- true }()
	<-done
	fmt.Println("end")
}
