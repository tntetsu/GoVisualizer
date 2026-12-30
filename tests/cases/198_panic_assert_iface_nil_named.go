package main

type I interface{ m() }

func main() {
	var i interface{}
	_ = i.(I)
}
