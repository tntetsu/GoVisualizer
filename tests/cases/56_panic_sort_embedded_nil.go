package main

import (
	"fmt"
	"sort"
)

type ByLen []string

func (b ByLen) Len() int           { return len(b) }
func (b ByLen) Less(i, j int) bool { return len(b[i]) < len(b[j]) }
func (b ByLen) Swap(i, j int)      { b[i], b[j] = b[j], b[i] }

// *ByLen を埋め込む（値のレシーバのメソッドが、ポインタを通して上がってくる）
type Words struct{ *ByLen }

func main() {
	w := Words{&ByLen{"ccc", "a", "bb"}}
	sort.Sort(w)
	fmt.Println(*w.ByLen)
	var empty Words
	sort.Sort(empty)
	fmt.Println("ここには来ない")
}
