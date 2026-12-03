package main

import (
	"fmt"
	"sort"
)

type Student struct {
	Name  string
	Score int
}

func main() {
	students := []Student{
		{"Alice", 82},
		{"Bob", 95},
		{"Carol", 78},
	}
	// 点数の高い順に並べ替える
	sort.Slice(students, func(i, j int) bool {
		return students[i].Score > students[j].Score
	})
	for _, s := range students {
		fmt.Println(s.Name, s.Score)
	}
}
