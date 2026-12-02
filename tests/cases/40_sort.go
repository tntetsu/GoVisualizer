package main

import (
	"fmt"
	"sort"
)

type Person struct {
	Name string
	Age  int
}

// 年齢で並べる（sort.Interface を満たす型）
type ByAge []Person

func (a ByAge) Len() int           { return len(a) }
func (a ByAge) Less(i, j int) bool { return a[i].Age < a[j].Age }
func (a ByAge) Swap(i, j int)      { a[i], a[j] = a[j], a[i] }

// ポインタのレシーバで sort.Interface を満たす型
type Board struct {
	cells []int
	swaps int
}

func (b *Board) Len() int           { return len(b.cells) }
func (b *Board) Less(i, j int) bool { return b.cells[i] > b.cells[j] }
func (b *Board) Swap(i, j int) {
	b.cells[i], b.cells[j] = b.cells[j], b.cells[i]
	b.swaps++
}

func main() {
	nums := []int{5, 2, 8, 1, 9, 3}
	sort.Slice(nums, func(i, j int) bool {
		return nums[i] > nums[j]
	})
	fmt.Println(nums)

	people := []Person{{"Alice", 30}, {"Bob", 25}, {"Carol", 30}, {"Dave", 20}}
	sort.SliceStable(people, func(i, j int) bool {
		return people[i].Age < people[j].Age
	})
	fmt.Println(people)

	sort.Sort(ByAge(people))
	fmt.Println(people)

	b := &Board{cells: []int{4, 7, 1, 7, 3}}
	sort.Sort(b)
	fmt.Println(b.cells, b.swaps)

	// 長いスライス（12 より長いと、本物はクイックソートの仲間で並べる）
	seed := 7
	long := make([]int, 60)
	for i := range long {
		seed = (seed*31 + 11) % 97
		long[i] = seed % 10
	}
	calls := 0
	sort.Slice(long, func(i, j int) bool {
		calls++
		return long[i] < long[j]
	})
	fmt.Println(long, calls)

	// 逆順に並んだ長いスライス・ほとんど並んだ長いスライス
	desc := make([]int, 55)
	for i := range desc {
		desc[i] = 100 - i
	}
	desc[10], desc[40] = desc[40], desc[10]
	calls = 0
	sort.Slice(desc, func(i, j int) bool {
		calls++
		return desc[i] < desc[j]
	})
	fmt.Println(desc[:5], desc[50:], calls)
	calls = 0
	sort.Slice(desc, func(i, j int) bool {
		calls++
		return desc[i] < desc[j]
	})
	fmt.Println(calls)

	// 同じ値の並び（sort.Slice は安定でない。本物と同じ並びになる）
	type item struct {
		key, id int
	}
	items := make([]item, 20)
	for i := range items {
		items[i] = item{i % 3, i}
	}
	sort.Slice(items, func(i, j int) bool { return items[i].key < items[j].key })
	fmt.Println(items)
	stable := make([]item, 45)
	for i := range stable {
		stable[i] = item{(i * 7) % 4, i}
	}
	sort.SliceStable(stable, func(i, j int) bool { return stable[i].key < stable[j].key })
	fmt.Println(stable)

	// 空・1 つ・部分スライス
	var empty []string
	sort.Slice(empty, func(i, j int) bool { return empty[i] < empty[j] })
	words := []string{"pear", "fig", "apple", "kiwi"}
	sort.Slice(words[1:], func(i, j int) bool { return words[1:][i] < words[1:][j] })
	fmt.Println(empty, words)
}
