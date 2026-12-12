// container/list（ADR-015）：list.List の小文字のフィールド len は外から使えない。本物は、同じ綴りの大文字のメソッド Len があると言う
package main

import (
	"container/list"
	"fmt"
)

func main() {
	l := list.New()
	l.PushBack(1)
	fmt.Println(l.len)
}
