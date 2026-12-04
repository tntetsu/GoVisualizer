package main

import "fmt"

// break の後も yield を呼び続ける、誤ったイテレーター
func Bad(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			ok := yield(i)
			fmt.Println("yield returned", ok)
		}
	}
}

func main() {
	for x := range Bad(3) {
		fmt.Println("x", x)
		if x == 1 {
			break
		}
	}
	fmt.Println("not reached")
}
