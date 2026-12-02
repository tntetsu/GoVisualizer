package main

func main() {
	var f func(int) int
	f = func(g func(x int) bool, _ int) (r int) { return }
	_ = f
}
