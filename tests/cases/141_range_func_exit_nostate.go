package main

import "fmt"

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		defer fmt.Println("find defer")
		for i := 0; i < n; i++ {
			if !yield(i) {
				fmt.Println("stopped at", i)
				return
			}
		}
	}
}

func find(n, want int) int {
	for x := range Count(n) {
		if x == want {
			return x * 10
		}
	}
	return -1
}

func named(n int) (total int, err error) {
	for x := range Count(n) {
		total += x
		if x == 3 {
			err = fmt.Errorf("stop at %d", x)
			return
		}
	}
	return total, nil
}

func deferInBody() {
	defer fmt.Println("deferInBody done")
	for x := range Count(3) {
		defer fmt.Println("body defer", x)
	}
	fmt.Println("after loop")
}

func labels() {
outer:
	for i := 0; i < 3; i++ {
		for x := range Count(3) {
			if x == 1 && i == 0 {
				continue outer
			}
			if i == 2 {
				break outer
			}
			fmt.Println("pair", i, x)
		}
		fmt.Println("end of i", i)
	}
	fmt.Println("labels done")
inner:
	for a := range Count(2) {
		for b := range Count(3) {
			if b == 1 {
				continue inner
			}
			fmt.Println("ab", a, b)
		}
	}
}

func nestedReturn() string {
	for i := range Count(3) {
		for j := range Count(3) {
			if i+j == 3 {
				return fmt.Sprint("found ", i, j)
			}
		}
	}
	return "none"
}

func main() {
	fmt.Println(find(5, 2))
	fmt.Println(find(2, 9))
	fmt.Println(named(10))
	fmt.Println(named(2))
	deferInBody()
	labels()
	fmt.Println(nestedReturn())
}
