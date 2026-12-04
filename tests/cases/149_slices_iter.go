package main

import (
	"fmt"
	"slices"
)

func evens(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i += 2 {
			if !yield(i) {
				return
			}
		}
	}
}

func main() {
	words := []string{"go", "is", "fun"}
	for i, w := range slices.All(words) {
		fmt.Println(i, w)
	}
	for w := range slices.Values(words) {
		fmt.Print(w, " ")
	}
	fmt.Println()
	for i, w := range slices.Backward(words) {
		fmt.Println(i, w)
		if i == 1 {
			break
		}
	}
	nums := slices.Collect(evens(10))
	fmt.Println(nums, len(nums))
	fmt.Println(slices.Collect(slices.Values([]int{})) == nil)
	sorted := slices.Sorted(slices.Values([]int{5, 2, 8, 1}))
	fmt.Println(sorted)
	more := slices.AppendSeq([]int{100}, evens(5))
	fmt.Println(more, len(more))
	fmt.Printf("%T\n", slices.All(words))
	fmt.Printf("%T\n", slices.Values(nums))
	fmt.Printf("%T\n", slices.Backward(nums))
	seq := slices.Values(words)
	fmt.Println(slices.Collect(seq))
	fmt.Println(slices.Sorted(seq))
	type pair struct{ a, b int }
	ps := slices.Collect(slices.Values([]pair{{1, 2}, {3, 4}}))
	fmt.Println(ps)
	for range slices.All(nums) {
		fmt.Print(".")
	}
	fmt.Println()
}
