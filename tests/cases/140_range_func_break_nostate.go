package main

import "fmt"

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		defer fmt.Println("defer in iterator")
		for i := 0; i < n; i++ {
			fmt.Println("yield", i)
			if !yield(i) {
				fmt.Println("stopped at", i)
				return
			}
		}
		fmt.Println("done")
	}
}

// yield の結果を見ないイテレーターでも、本体を呼ばないで終わる例は後で（P8-004）
func main() {
	for x := range Count(10) {
		if x == 2 {
			break
		}
		fmt.Println("body", x)
	}
	fmt.Println("after")
	for x := range Count(2) {
		fmt.Println("body", x)
	}
	fmt.Println("end")
}
