package main

func apply(f func(int) int, x int) int { return f(x) }

func main() {
	println(apply(func(a, b int) int { return a + b }, 1))
}
