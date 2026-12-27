package main

import "slices"

func main() {
	xs := []int{1, 2, 3}
	s := "a"
	n := 1
	_ = slices.Delete(xs, 0, 1, 2)
	_, _ = s, n
}
