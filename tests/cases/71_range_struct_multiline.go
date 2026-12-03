package main

import (
	"fmt"
	"strconv"
)

type Item struct {
	Name  string
	Price int
}

func main() {
	var best Item
	for _, c := range []struct {
		s    string
		base int
	}{{"ff", 16}, {"12", 8}, {"z", 10}} {
		v, err := strconv.ParseInt(c.s, c.base, 64)
		fmt.Println(v, err)
	}
	total := 0
	for i, it := range []Item{
		{"pen", 100},
		{"note", 250},
	} {
		total += it.Price * (i + 1)
		if it.Price > best.Price {
			best = it
		}
	}
	fmt.Println(best.Name, total)
}
