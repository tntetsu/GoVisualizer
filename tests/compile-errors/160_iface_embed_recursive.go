package main

type A interface {
	B
	M()
}

type B interface {
	A
}

func main() {
}
