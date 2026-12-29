package main

type L struct {
	m map[L]bool
}

func main() {
	var a L
	_ = a
}
