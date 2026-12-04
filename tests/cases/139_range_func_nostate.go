package main

import "fmt"

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

func Pairs(names []string) func(func(int, string) bool) {
	return func(yield func(int, string) bool) {
		for i, s := range names {
			if !yield(i, s) {
				return
			}
		}
	}
}

func Ticks(yield func() bool) {
	for i := 0; i < 2; i++ {
		if !yield() {
			return
		}
	}
}

func main() {
	sum := 0
	for x := range Count(5) {
		if x == 1 {
			continue
		}
		sum += x
	}
	fmt.Println("sum", sum)
	for i, s := range Pairs([]string{"a", "b", "c"}) {
		fmt.Println(i, s)
	}
	n := 0
	for range Ticks {
		n++
	}
	for range 2 {
		n++
	}
	fmt.Println("ticks", n)
	var k int
	for k = range Count(3) {
	}
	fmt.Println("k", k)
	for i := range Count(2) {
		for j := range Count(2) {
			fmt.Println(i, j)
		}
	}
}
