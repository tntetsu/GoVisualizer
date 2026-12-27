// slices の書き換えを決まった種の乱数の順に続けて、同じ配列を共有するスライスの中身・長さ・容量が本物と同じかを調べる
package main

import (
	"fmt"
	"slices"
)

func main() {
	seed := uint32(12345)
	next := func(n int) int {
		seed = seed*1103515245 + 12345
		return int(seed>>16) % n
	}
	s := []int{1, 2, 3, 4}
	sum := 0
	for step := range 120 {
		old := s
		i := next(len(s) + 1)
		op := next(6)
		switch op {
		case 0, 1:
			s = slices.Insert(s, i, step, step)
		case 2:
			j := i + next(len(s)-i+1)
			s = slices.Delete(s, i, min(j, i+3))
		case 3:
			s = slices.Compact(s)
		case 4:
			s = slices.Insert(s, i, s[:next(len(s)+1)/2]...)
		case 5:
			m := 2 + next(5)
			s = slices.DeleteFunc(s, func(x int) bool { return x%m == 1 })
		}
		for k, v := range old {
			sum = (sum*31 + v*k) % 1000003
		}
		if len(s) > 20 {
			s = slices.Concat(s[:3], s[15:])
		}
		if step%10 == 0 {
			fmt.Println(step, op, s, len(s), cap(s), sum)
		}
	}
	fmt.Println(s, sum)
}
