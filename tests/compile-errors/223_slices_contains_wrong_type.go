package main

import (
	"slices"
)

func main() {
	xs := []int{1, 2}
	_ = slices.Contains(xs, "a")
}
