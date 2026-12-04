// チャネル：ゴルーチンのあいだで値を受け渡します。
// バッファのないチャネルは、送り手と受け手がそろうまで待ちます。
// バッファのあるチャネルは、いっぱいになるまで待たずに送れます。
// 送り手が close すると、受け手の for range が終わります。

package main

import "fmt"

// producer は 1 から n までの 2 乗を送り、最後に close します
func producer(out chan<- int, n int) {
	for i := 1; i <= n; i++ {
		fmt.Println("send", i*i)
		out <- i * i
	}
	close(out)
}

func main() {
	// バッファのないチャネル：生産者と消費者
	ch := make(chan int)
	go producer(ch, 3)
	sum := 0
	for v := range ch {
		fmt.Println("recv", v)
		sum += v
	}
	fmt.Println("sum", sum)

	// バッファのあるチャネル：3 個までは受け手がいなくても送れます
	buf := make(chan string, 3)
	buf <- "a"
	buf <- "b"
	buf <- "c"
	fmt.Println("len", len(buf), "cap", cap(buf))
	close(buf)
	for s := range buf {
		fmt.Println("got", s)
	}

	// 閉じたチャネルから受け取ると、ゼロ値と false
	v, ok := <-ch
	fmt.Println(v, ok)
}
