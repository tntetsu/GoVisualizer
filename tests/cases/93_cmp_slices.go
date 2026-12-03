package main

import (
	"cmp"
	"fmt"
	"slices"
)

type Person struct {
	Name string
	Age  int
}

type Ages []int

func main() {
	fmt.Println(cmp.Compare(3, 5), cmp.Compare("b", "a"), cmp.Compare(2.5, 2.5))
	fmt.Println(cmp.Less(1, 2), cmp.Less("x", "x"))
	var x, y float64 = 1.5, -0.5
	fmt.Println(cmp.Compare(x, y), cmp.Less(y, x))

	nums := []int{5, 2, 8, 1, 9, 3}
	slices.Sort(nums)
	fmt.Println(nums)
	words := []string{"pear", "apple", "fig"}
	slices.Sort(words)
	fmt.Println(words, slices.Contains(words, "fig"), slices.Contains(words, "kiwi"))
	fmt.Println(slices.Index(nums, 8), slices.Index(nums, 7))
	fmt.Println(slices.Max(nums), slices.Min(nums), slices.Max(words), slices.Min([]float64{2.5, -1, 3}))
	i, found := slices.BinarySearch(nums, 5)
	fmt.Println(i, found)
	i, found = slices.BinarySearch(nums, 4)
	fmt.Println(i, found)
	slices.Reverse(nums)
	fmt.Println(nums)
	fmt.Println(slices.Equal(nums, []int{9, 8, 5, 3, 2, 1}), slices.Equal(nums, nums[:3]), slices.Equal([]int{}, nil))

	ages := Ages{30, 10, 20}
	slices.Sort(ages)
	fmt.Printf("%v %T\n", ages, ages)

	people := []Person{{"Alice", 30}, {"Bob", 25}, {"Carol", 35}, {"Dave", 25}, {"Eve", 28}}
	calls := 0
	slices.SortFunc(people, func(a, b Person) int {
		calls++
		fmt.Printf("cmp(%s,%s) ", a.Name, b.Name)
		return cmp.Compare(a.Age, b.Age)
	})
	fmt.Println()
	fmt.Println(people, calls)
	slices.SortFunc(words, func(a, b string) int { return cmp.Compare(b, a) })
	fmt.Println(words)

	big := []int{}
	for k := 0; k < 20; k++ {
		big = append(big, (k*7)%13)
	}
	n := 0
	slices.SortFunc(big, func(a, b int) int {
		n++
		return b - a
	})
	fmt.Println(big, n)

	sub := nums[1:4]
	slices.Reverse(sub)
	fmt.Println(nums, sub)
	var empty []int
	fmt.Println(slices.Contains(empty, 1), slices.Index(empty, 1))
	fmt.Println(slices.Max(empty))
}
