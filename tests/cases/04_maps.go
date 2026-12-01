package main

import (
	"fmt"
	"sort"
)

func main() {
	ages := map[string]int{"alice": 30, "bob": 25}
	ages["carol"] = 35
	ages["bob"]++
	fmt.Println(ages, len(ages))
	keys := []string{}
	for k := range ages {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	fmt.Println(keys)
	v, ok := ages["dave"]
	fmt.Println(v, ok)
	delete(ages, "alice")
	delete(ages, "nobody")
	fmt.Println(ages)
	var nm map[string]int
	fmt.Println(nm["x"], len(nm), nm == nil)
	grid := map[[2]int]bool{}
	k := [2]int{1, 2}
	grid[k] = true
	k2 := [2]int{2, 1}
	fmt.Println(grid[k], grid[k2])
	type key struct{ a, b int }
	m2 := map[key]string{{1, 2}: "x"}
	fmt.Println(m2[key{1, 2}], m2)
	m3 := map[int][]int{}
	m3[1] = append(m3[1], 10)
	m3[1] = append(m3[1], 20)
	fmt.Println(m3)
	m4 := map[float64]string{0.5: "half", -1: "neg"}
	fmt.Println(m4)
	m5 := map[bool]int{true: 1, false: 0}
	fmt.Println(m5)
}
