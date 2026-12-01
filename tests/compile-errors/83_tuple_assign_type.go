package main

func f() (int, int) { return 1, 2 }

func main() {
	var s string
	var n int
	n, s = f()
	_, _ = n, s
}
