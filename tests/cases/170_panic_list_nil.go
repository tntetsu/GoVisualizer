// container/list（ADR-015）：nil の *list.List のメソッドは、本物と同じく nil の参照の panic（list.go の中で l.root を読む）
package main

import (
	"container/list"
	"fmt"
)

func main() {
	var l *list.List
	fmt.Println("before")
	l.PushBack(1)
	fmt.Println("after")
}
