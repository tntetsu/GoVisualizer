package main

import "fmt"

func bubbleSort(a []int) {
	n := len(a)
	for i := 0; i < n-1; i++ {
		for j := 0; j < n-1-i; j++ {
			if a[j] > a[j+1] {
				a[j], a[j+1] = a[j+1], a[j]
			}
		}
	}
}

func main() {
	nums := []int{5, 3, 8, 1, 2}
	bubbleSort(nums)
	fmt.Println(nums)
}
