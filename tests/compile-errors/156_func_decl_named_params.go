package main

func apply(f func(int) int) {}

func add(a, b int) int { return a + b }

func main() {
	apply(add)
}
