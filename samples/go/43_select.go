// select：いくつかのチャネルのうち、進めるものを 1 つ選んで進みます。
// どれも進めないとき、default があればそれを、なければ進めるまで待ちます。
// time.After は、決まった時間のあとに値が届くチャネルです（この画面の時計は仮の時計です）。

package main

import (
	"fmt"
	"time"
)

// counter は 0, 1, 2, … を送り、quit を受け取ったら止まります
func counter(nums chan<- int, quit <-chan bool) {
	for i := 0; ; i++ {
		select {
		case nums <- i:
		case <-quit:
			fmt.Println("counter stops")
			close(nums)
			return
		}
	}
}

func slow(out chan<- string) {
	time.Sleep(50 * time.Millisecond)
	out <- "slow result"
}

func main() {
	nums := make(chan int)
	quit := make(chan bool)
	go counter(nums, quit)
	for k := 0; k < 3; k++ {
		fmt.Println("recv", <-nums)
	}
	quit <- true
	_, ok := <-nums
	fmt.Println("nums open:", ok)

	// default：待たずに先へ進む
	msgs := make(chan string, 1)
	select {
	case m := <-msgs:
		fmt.Println("got", m)
	default:
		fmt.Println("no message yet")
	}

	// 時間切れ：slow が 50ms かかるので、20ms の time.After が先に届く
	out := make(chan string)
	go slow(out)
	select {
	case r := <-out:
		fmt.Println(r)
	case <-time.After(20 * time.Millisecond):
		fmt.Println("timeout")
	}
	fmt.Println(<-out)
}
