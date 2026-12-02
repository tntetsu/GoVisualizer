package main

func main() {
	var f func(int) int = func(p *int, m map[string]int) {}
	_ = f
}
