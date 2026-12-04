package main

import "fmt"

var saved func(int) bool

// yield を取っておく、誤ったイテレーター
func Keep(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		saved = yield
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func main() {
	sum := 0
	for x := range Keep(3) {
		sum += x
	}
	fmt.Println("sum", sum)
	saved(10)
	fmt.Println("not reached")
}
