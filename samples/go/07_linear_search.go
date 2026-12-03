package main

import "fmt"

func linearSearch(a []int, target int) int {
	for i := 0; i < len(a); i++ {
		if a[i] == target {
			return i
		}
	}
	return -1
}

func main() {
	a := []int{4, 2, 7, 1, 9, 3}
	fmt.Println(linearSearch(a, 9))
	fmt.Println(linearSearch(a, 5))
}
