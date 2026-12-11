// nil の外側のポインタから、埋め込んだ構造体のポインタのレシーバのメソッドを呼ぶ：nil の参照のパニック（台帳 XR-046）
package main

import "fmt"

type Inner struct{ s string }

func (h *Inner) Say() { fmt.Println(h.s) }

type Outer struct{ Inner }

func main() {
	var m *Outer
	fmt.Println("before")
	m.Say()
}
