package main

func NotFunc(n int) {}

func main() {
	for x := range NotFunc {
		_ = x
	}
}
