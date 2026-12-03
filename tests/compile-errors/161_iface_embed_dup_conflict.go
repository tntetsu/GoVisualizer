package main

type A interface {
	M()
}

type B interface {
	A
	M() int
}

func main() {
}
