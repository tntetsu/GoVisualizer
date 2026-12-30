package main

import "fmt"

type T struct{}

func (*T) m() {}

type I interface{ m() }

// ポインタのレシーバのメソッドは、値の型は持たない
func main() {
	var p any = &T{}
	_, ok := p.(I)
	fmt.Println(ok)
	var i any = T{}
	_ = i.(I)
}
