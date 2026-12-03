package main

import "fmt"

func selectionSort(a []int) {
	n := len(a)
	for i := 0; i < n-1; i++ {
		minIdx := i
		for j := i + 1; j < n; j++ {
			if a[j] < a[minIdx] {
				minIdx = j
			}
		}
		a[i], a[minIdx] = a[minIdx], a[i]
	}
}

func main() {
	nums := []int{64, 25, 12, 22, 11}
	selectionSort(nums)
	fmt.Println(nums)
}
