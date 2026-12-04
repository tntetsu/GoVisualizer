package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	ages := map[string]int{"bob": 30, "alice": 25, "carol": 35}
	keys := slices.Sorted(maps.Keys(ages))
	fmt.Println(keys)
	vals := slices.Sorted(maps.Values(ages))
	fmt.Println(vals)
	total := 0
	for k, v := range maps.All(ages) {
		total += v + len(k)
	}
	fmt.Println(total)
	c := maps.Collect(maps.All(ages))
	fmt.Println(len(c), c["bob"], maps.Equal(c, ages))
	cl := maps.Clone(ages)
	cl["dave"] = 40
	fmt.Println(len(ages), len(cl), maps.Equal(cl, ages))
	maps.Copy(cl, map[string]int{"bob": 31, "erin": 22})
	fmt.Println(len(cl), cl["bob"])
	maps.DeleteFunc(cl, func(k string, v int) bool { return v > 30 })
	fmt.Println(slices.Sorted(maps.Keys(cl)))
	inv := map[int]string{}
	maps.Insert(inv, slices.All([]string{"x", "y", "z"}))
	fmt.Println(inv)
	var nilm map[string]int
	fmt.Println(maps.Clone(nilm) == nil, maps.Equal(nilm, map[string]int{}))
	fmt.Printf("%T %T\n", maps.Keys(ages), maps.All(ages))
	fmt.Println(maps.Collect(slices.All([]string{"p", "q"})))
	defer func() { fmt.Println("recovered:", recover()) }()
	maps.Insert(nilm, maps.All(ages))
}
