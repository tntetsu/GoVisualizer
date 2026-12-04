package main

import "fmt"

// ポインタを通した書き込みと、変数への書き込みが競合する（チャネルの送信より前の main の書き込み）
func main() {
	x := 0
	p := &x
	done := make(chan bool)
	go func() {
		*p = 1
		done <- true
	}()
	x = 2
	<-done
	fmt.Println(x)
}
