package main

import "fmt"

func classify(n int) string {
	switch {
	case n < 0:
		return "negative"
	case n == 0:
		return "zero"
	case n%2 == 0:
		return "even"
	}
	return "odd"
}

func main() {
	for i := -1; i < 4; i++ {
		fmt.Println(i, classify(i))
	}
	switch x := 2; x {
	case 1, 2:
		fmt.Println("one or two")
		fallthrough
	case 3:
		fmt.Println("three")
	default:
		fmt.Println("default")
	}
outer:
	for i := 0; i < 3; i++ {
		for j := 0; j < 3; j++ {
			if j == 2 {
				continue outer
			}
			if i == 2 {
				break outer
			}
			fmt.Println(i, j)
		}
	}
	n := 0
	for {
		n++
		if n > 5 {
			break
		}
	}
	fmt.Println(n)
	for i := range 3 {
		fmt.Print(i)
	}
	fmt.Println()
	if v := n * 2; v > 10 {
		fmt.Println("big", v)
	} else if v > 5 {
		fmt.Println("mid", v)
	} else {
		fmt.Println("small", v)
	}
	k := 0
	for k < 3 {
		k++
	}
	fmt.Println(k)
}
