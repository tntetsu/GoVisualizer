package main

import (
	"fmt"
	"runtime"
)

// ゴルーチンの中のパニックは、main の途中でもプログラム全体を終わらせる
func worker(id int) {
	fmt.Println("worker", id)
	var s []int
	_ = s[id]
}

func main() {
	go worker(1)
	fmt.Println("main")
	runtime.Gosched()
	fmt.Println("not reached")
}
