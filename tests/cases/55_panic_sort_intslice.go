package main

import (
	"fmt"
	"sort"
)

func main() {
	s := sort.IntSlice{3, 1, 2}
	sort.Sort(sort.Reverse(s))
	fmt.Println(s, s.Len())
	s.Swap(0, 2)
	fmt.Println(s, s.Less(0, 1))
	fmt.Println(s.Less(1, 5))
}
