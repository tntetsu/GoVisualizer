package main

import (
	"fmt"
	"sort"
)

func main() {
	arr := [3]int{3, 1, 2}
	fmt.Println("配列は sort.Slice に渡せない")
	sort.Slice(arr, func(i, j int) bool { return arr[i] < arr[j] })
	fmt.Println(arr)
}
