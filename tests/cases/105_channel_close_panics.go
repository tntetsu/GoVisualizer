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

	// 送り手が待っている間に close すると、送り手の側でパニック。
	// started で送り手が動き出したのを待ってから close し、done で送り手が終わるのを待つ（同期がないと、送り手が動く前に
	// main が終わる回と、動いてから終わる回があり、本物の出力が CI でだけ揺れた。HAR-015 の追記）
	c := make(chan int)
	started := make(chan bool)
	done := make(chan bool)
	go func() {
		defer func() {
			fmt.Println("sender:", recover())
			done <- true
		}()
		started <- true
		c <- 1
	}()
	<-started
	fmt.Println("before close")
	close(c)
	v, ok := <-c
	fmt.Println(v, ok)
	<-done
	fmt.Println("end")
}
