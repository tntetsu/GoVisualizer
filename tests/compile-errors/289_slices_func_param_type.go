package main

import "slices"

func main() {
	xs := []int{1, 2, 3}
	s := "a"
	n := 1
	_ = slices.IndexFunc(xs, func(x string) bool { return x == s })
	_, _ = s, n
}
