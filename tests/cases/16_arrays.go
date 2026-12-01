package main

import "fmt"

func double(a [3]int) [3]int {
	for i := range a {
		a[i] *= 2
	}
	return a
}

func doubleP(a *[3]int) {
	for i := range a {
		a[i] *= 2
	}
}

func main() {
	a := [3]int{1, 2, 3}
	b := double(a)
	fmt.Println(a, b)
	doubleP(&a)
	fmt.Println(a, len(a))
	var grid [3][3]int
	for i := 0; i < 3; i++ {
		for j := 0; j < 3; j++ {
			grid[i][j] = i * j
		}
	}
	fmt.Println(grid)
	c := [...]string{"x", "y"}
	fmt.Println(len(c), c, a == [3]int{2, 4, 6})
	for i, v := range a {
		a[2] = 100
		fmt.Print(i, v, " ")
	}
	fmt.Println(a)
	idx := [5]int{1: 10, 3: 30}
	fmt.Println(idx)
}
