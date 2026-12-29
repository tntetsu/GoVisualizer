package main

type B struct{ m map[C]int }
type C = D
type D struct{ f func() }

func main() {
	var b B
	_ = b
}
