package main

import "fmt"

// 本体の panic を recover して、続けてしまう誤ったイテレーター
func Swallow(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		defer func() {
			r := recover()
			fmt.Println("iterator recovered:", r)
		}()
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func main() {
	for x := range Swallow(3) {
		fmt.Println("x", x)
		if x == 1 {
			panic("boom")
		}
	}
	fmt.Println("not reached")
}
