package main

import "fmt"

func quickSort(a []int, lo, hi int) {
	if lo >= hi {
		return
	}
	pivot := a[hi]
	i := lo
	for j := lo; j < hi; j++ {
		if a[j] < pivot {
			a[i], a[j] = a[j], a[i]
			i++
		}
	}
	a[i], a[hi] = a[hi], a[i]
	quickSort(a, lo, i-1)
	quickSort(a, i+1, hi)
}

func main() {
	nums := []int{5, 3, 8, 1, 2, 7}
	quickSort(nums, 0, len(nums)-1)
	fmt.Println(nums)
}
