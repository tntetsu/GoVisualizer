package main

func f() (int, int) { return 1, 2 }

func g() (int, int, int) {
	return f()
}

func main() {
	g()
}
