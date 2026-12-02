package main

import "sort"

type Nums struct{ v []int }

func (n *Nums) Len() int           { return len(n.v) }
func (n *Nums) Less(i, j int) bool { return n.v[i] < n.v[j] }
func (n *Nums) Swap(i, j int)      { n.v[i], n.v[j] = n.v[j], n.v[i] }

func main() {
	n := Nums{[]int{2, 1}}
	sort.Sort(n)
}
