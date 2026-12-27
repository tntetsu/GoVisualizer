package main

import "slices"

func main() {
	xs := []int{1, 2, 3}
	s := "a"
	n := 1
	_ = slices.Insert(xs, 0, s...)
	_, _ = s, n
}
