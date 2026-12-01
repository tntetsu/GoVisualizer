package main

func f() int { return 1 }

func main() {
	var a, b int = f()
	_, _ = a, b
}
