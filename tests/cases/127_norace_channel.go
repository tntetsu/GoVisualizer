package main

import "fmt"

// 書いてからチャネルで知らせる（送信は受信より先）。close も同じ
func main() {
	result := 0
	done := make(chan bool)
	go func() {
		result = 42
		done <- true
	}()
	<-done
	fmt.Println(result)

	msg := ""
	quit := make(chan struct{})
	go func() {
		msg = "bye"
		close(quit)
	}()
	<-quit
	fmt.Println(msg)

	// バッファのないチャネルは、受信が送信の終わりより先
	x := 0
	ack := make(chan int)
	go func() {
		x = 1
		<-ack
	}()
	ack <- 0
	fmt.Println(x)
}
