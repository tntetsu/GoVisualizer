package main

func apply(f func(int) int) {}

func main() {
	apply(func(xs ...string) (n int, err error) { return })
}
