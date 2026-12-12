// container/list（ADR-015）：list.Element の複合リテラルに、小文字のフィールド list は書けない（Value は書ける）
package main

import (
	"container/list"
	"fmt"
)

func main() {
	e := &list.Element{Value: 1, list: nil}
	fmt.Println(e.Value)
}
