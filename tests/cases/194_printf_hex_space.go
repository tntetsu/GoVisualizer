package main

import "fmt"

type B []byte
type S string

// 空白のフラグを付けた %x・%X（バイトの間を空白で区切る）。文字列と []byte（台帳 XR-084）
func main() {
	b := []byte("abc")
	fmt.Printf("[% x]\n", "ab")
	fmt.Printf("[% X]\n", "ab\xff")
	fmt.Printf("[% x]\n", b)
	fmt.Printf("[% X]\n", []byte{0xde, 0xad, 0xbe, 0xef})
	fmt.Printf("[% x][% x][% x]\n", "", []byte{}, "a")
	fmt.Printf("[%# x][%# X]\n", "ab", b)
	fmt.Printf("[%#x][%#X][%#x]\n", "ab", b, "")
	fmt.Printf("[% 10x][%- 10x]|[% 010x]\n", "ab", b, "ab")
	fmt.Printf("[% .2x][%.2x][%# .2x][%.9x]\n", "abcd", b, "abcd", "ab")
	fmt.Printf("[% x][% x][% x]\n", [3]byte{1, 2, 3}, B("xyz"), S("xyz"))
	fmt.Printf("[% x][% x][% X]\n", 255, -255, 255)
	fmt.Printf("[% x][% x]\n", []int{10, 11}, []string{"ab", "cd"})
	fmt.Printf("[% x][%+x]\n", "日本", "ab")
	fmt.Printf("[% x]\n", [][]byte{{1, 2}, {3}})
	fmt.Println(fmt.Sprintf("% x", "hi"), fmt.Sprintf("% X", []byte("hi")))
	// 0 のフラグは、文字列も 0 で埋める
	fmt.Printf("[%05s][%-05s][%05q][%05v][%05x][%-05x]|[%05X][%05s]\n", "a", "a", "a", "a", "a", "a", []byte("a"), "-a")
}
