package main

import "fmt"

type point struct{ x, y int }

func main() {
	// バッファあり：空きがあれば待たない
	ch := make(chan int, 3)
	ch <- 1
	ch <- 2
	fmt.Println(len(ch), cap(ch))
	fmt.Println(<-ch, <-ch)
	fmt.Println(len(ch))

	// 生産者と消費者（バッファ 2）。出力は main だけが出す（生産者も表示すると、2 つの表示の順が
	// 本物でもスケジューラーの割り込みで変わる。CI で揺れた。HAR-015 の追記）
	jobs := make(chan int, 2)
	go func() {
		for i := 0; i < 5; i++ {
			jobs <- i
		}
	}()
	for i := 0; i < 5; i++ {
		fmt.Println("got", <-jobs)
	}

	// 構造体・文字列の値。送った後に元を変えても、届いた値は変わらない
	pc := make(chan point, 1)
	p := point{1, 2}
	pc <- p
	p.x = 100
	q, ok := <-pc
	fmt.Println(q, ok, p)

	var s string
	var ok2 bool
	sc := make(chan string, 1)
	sc <- "go"
	s, ok2 = <-sc
	fmt.Println(s, ok2)

	// 送るだけ・受け取るだけの向きの付いた変数を通す
	var in chan<- int = ch
	var out <-chan int = ch
	in <- 42
	fmt.Println(<-out)

	// 満杯のバッファに送ると、受け手が来るまで待つ。受け手が取り出した値は、チャネルで main に返す
	// （受け手が表示すると、main が先に終わって表示が出ないことが本物でもある）
	full := make(chan int, 1)
	full <- 1
	taken := make(chan int)
	go func() {
		taken <- <-full
	}()
	full <- 2
	fmt.Println("put 2", "take", <-taken)
	fmt.Println(<-full)
}
