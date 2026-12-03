package main

import (
	"fmt"
	"runtime"
)

// ゴルーチンの順（ADR-009 の 1）：go 文は次に動く席へ、Gosched は全体の列の後ろへ。本物の GOMAXPROCS=1 と同じ順
func say(s string, n int) {
	for i := 0; i < n; i++ {
		fmt.Println(s, i)
		runtime.Gosched()
	}
}

func main() {
	go say("a", 3)
	go say("b", 3)
	fmt.Println("goroutines:", runtime.NumGoroutine())
	say("main", 3)
	// main が終わると、残ったゴルーチンは動かずに終わる
	go say("never", 1)
}
