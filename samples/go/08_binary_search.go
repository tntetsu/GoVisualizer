package main

import "fmt"

func binarySearch(a []int, target int) int {
	lo := 0
	hi := len(a) - 1
	for lo <= hi {
		mid := (lo + hi) / 2
		if a[mid] == target {
			return mid
		} else if a[mid] < target {
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	return -1
}

func main() {
	a := []int{1, 3, 5, 7, 9, 11, 13}
	fmt.Println(binarySearch(a, 9))
	fmt.Println(binarySearch(a, 4))
}
