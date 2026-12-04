package main

import "fmt"

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		defer fmt.Println("iterator defer")
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func safe() (msg string) {
	defer func() {
		if r := recover(); r != nil {
			msg = fmt.Sprint("recovered: ", r)
		}
	}()
	for x := range Count(5) {
		if x == 2 {
			panic("boom")
		}
		fmt.Println("x", x)
	}
	return "no panic"
}

func main() {
	fmt.Println(safe())
	defer fmt.Println("main defer")
	for x := range Count(3) {
		fmt.Println("y", x)
		if x == 1 {
			var a []int
			_ = a[x]
		}
	}
}
