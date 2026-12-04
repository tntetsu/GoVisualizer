// ゴルーチンのリーク：main が終わった時に、止まったまま残っているゴルーチンです。
// worker は jobs から仕事を受け取りますが、main が close(jobs) を忘れているので、
// 仕事が終わった後も for range で次の仕事を待ち続けます。
// 本物の Go は main が終わると何も言わずに消しますが、長く動くプログラムではメモリを使い続けます。
// この画面では、終わりに止まったままのゴルーチンを、止まっている行とともに並べます。

package main

import (
	"fmt"
	"time"
)

func worker(id int, jobs <-chan int, results chan<- int) {
	for j := range jobs {
		results <- j * j
	}
	fmt.Println("worker", id, "done") // close されないので、ここには来ない
}

func main() {
	jobs := make(chan int, 3)
	results := make(chan int, 3)
	for id := 1; id <= 2; id++ {
		go worker(id, jobs, results)
	}
	for j := 1; j <= 3; j++ {
		jobs <- j
	}
	// close(jobs) を忘れている
	sum := 0
	for k := 0; k < 3; k++ {
		r := <-results
		sum += r
	}
	fmt.Println("sum", sum)
	time.Sleep(10 * time.Millisecond) // 少し待つ間に、どちらの worker も次の仕事を待つ所まで進む
	fmt.Println("main done")
}
