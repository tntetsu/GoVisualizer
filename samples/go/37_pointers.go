package main

import "fmt"

func swap(a, b *int) {
	*a, *b = *b, *a
}

func main() {
	x := 1
	y := 2
	swap(&x, &y)
	fmt.Println(x, y)
	p := &x
	*p = 10
	fmt.Println(x, *p)
	nums := [3]int{1, 2, 3}
	q := &nums[1]
	*q = 20
	fmt.Println(nums)
}
