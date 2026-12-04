package main

import "fmt"

func Again(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			func() {
				defer func() { fmt.Println("rec", recover()) }()
				yield(i)
			}()
		}
	}
}

func main() {
	for x := range Again(3) {
		fmt.Println("x", x)
		panic("boom")
	}
}
