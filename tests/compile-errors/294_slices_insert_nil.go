package main

import "slices"

func main() {
	xs := []int{1, 2, 3}
	s := "a"
	n := 1
	_ = slices.Insert(nil, 0, xs...)
	_, _ = s, n
}
