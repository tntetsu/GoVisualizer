package main

type T struct{}
type I interface{ m() }

func main() {
	var i interface{} = T{}
	_ = i.(I)
}
