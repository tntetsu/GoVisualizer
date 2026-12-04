package main

func Three(yield func(int, int, int) bool) {}

func main() {
	for x := range Three {
		_ = x
	}
}
