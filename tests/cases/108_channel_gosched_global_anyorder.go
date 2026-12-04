package main

import (
	"fmt"
	"runtime"
)

// runtime.Gosched() は全体の列の後ろへ回る。チャネルで起こされたゴルーチンが自分の列に入ると、それより後になる
// 同期で決まらない順を含むので _anyorder（行を並べ替えて比べる。HAR-014）。自分の列に入れると x の行が出なくなる
func main() {
	ch := make(chan int)
	go func() {
		go func() { fmt.Println("x") }()
		v := <-ch // 待っている送り手を起こす（x は次に動く席から自分の列へ押し出される）
		fmt.Println("w got", v)
	}()
	go func() {
		ch <- 1
		fmt.Println("s sent")
	}()
	runtime.Gosched()
	fmt.Println("main")
}
