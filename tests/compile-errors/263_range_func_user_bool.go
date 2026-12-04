package main

type B bool

func UB(yield func(int) B) {}

func main() {
	for x := range UB {
		_ = x
	}
}
