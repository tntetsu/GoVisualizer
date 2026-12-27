package main

import "slices"

func main() {
	xs := []int{1, 2, 3}
	s := "a"
	n := 1
	slices.SortFunc(xs, func(a, b int) bool { return a < b })
	_, _ = s, n
}
