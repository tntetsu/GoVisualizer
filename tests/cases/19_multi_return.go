package main

import "fmt"

func divmod(a, b int) (q, r int) {
	q = a / b
	r = a % b
	return
}

func swap(a, b string) (string, string) {
	return b, a
}

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func pair() (int, error) {
	return 1, nil
}

func show(n int, err error) {
	fmt.Println(n, err)
}

func main() {
	q, r := divmod(17, 5)
	fmt.Println(q, r)
	a, b := swap("x", "y")
	fmt.Println(a, b)
	fmt.Println(sum(), sum(1, 2, 3), sum([]int{4, 5}...))
	show(pair())
	fmt.Println(divmod(9, 4))
	x, y := 1, 2
	x, y = y, x+y
	fmt.Println(x, y)
	s := []int{1, 2, 3}
	i := 0
	i, s[i] = 1, 9
	fmt.Println(i, s)
}
