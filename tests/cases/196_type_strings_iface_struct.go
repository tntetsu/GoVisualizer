package main

import "fmt"

type T struct{ a int }
type I interface{ m() }
type E interface {
	I
	fmt.Stringer
}

// %T・%#v が書く、名前のないインターフェース型・構造体型（台帳 XR-084 と同じ原因）
func main() {
	fmt.Printf("%T\n", []interface {
		m()
		A(x int) string
	}{})
	fmt.Printf("%T\n", map[string]interface {
		I
		Z()
	}{})
	fmt.Printf("%T %T %T\n", []E{}, []interface{}{}, []any{})
	fmt.Printf("%T\n", struct{ x interface{ m() } }{})
	fmt.Printf("%T\n", func(interface{ String() string }) {})
	fmt.Printf("%T %T %T\n", struct{}{}, struct{ x, y int }{}, []struct{ s string }{})
	fmt.Printf("%T\n", struct {
		T
		p *T
	}{})
	fmt.Printf("%v %+v\n", struct{ x, y int }{1, 2}, struct{ x, y int }{1, 2})
	fmt.Printf("%#v\n", struct{ x, y int }{1, 2})
	fmt.Printf("%v %#v\n", []interface{ m() }{nil}, []interface{ m() }{nil})
	fmt.Printf("%#v %#v\n", []error{nil}, []any{nil, 1})
	fmt.Printf("%#v\n", struct{ e error }{})
}
