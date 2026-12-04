// デッドロック：どのゴルーチンも待っていて、だれも先に進めなくなった状態です。
// producer は値を送り終えても close を忘れているので、main の for range は次の値を待ち続けます。
// ほかに動けるゴルーチンがないので、本物の Go と同じく
// 「fatal error: all goroutines are asleep - deadlock!」で止まり、待っているゴルーチンを並べます。
// 直すには、producer の最後に close(out) を足します。

package main

import "fmt"

func producer(out chan<- int, n int) {
	for i := 1; i <= n; i++ {
		out <- i * 10
	}
	// close(out) を忘れている
}

func main() {
	ch := make(chan int)
	go producer(ch, 3)
	sum := 0
	for v := range ch {
		sum += v
		fmt.Println("recv", v, "sum", sum)
	}
	fmt.Println("never reached")
}
