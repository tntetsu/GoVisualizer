package main

import (
	"fmt"
	"sort"
)

type Fruit struct {
	Name  string
	Color string
}

func main() {
	fruits := []Fruit{{"banana", "yellow"}, {"apple", "red"}, {"cherry", "red"}, {"blueberry", "blue"}}
	// 名前の辞書順に並べ替える
	sort.Slice(fruits, func(i, j int) bool {
		return fruits[i].Name < fruits[j].Name
	})
	for _, f := range fruits {
		fmt.Printf("%s (%s)\n", f.Name, f.Color)
	}
}
