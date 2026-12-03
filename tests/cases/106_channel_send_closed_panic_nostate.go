package main

import "fmt"

// 閉じたチャネルへの送信は、recover しなければプログラムを終わらせる
func main() {
	ch := make(chan int, 2)
	ch <- 1
	close(ch)
	fmt.Println(<-ch)
	ch <- 2
	fmt.Println("not reached")
}
