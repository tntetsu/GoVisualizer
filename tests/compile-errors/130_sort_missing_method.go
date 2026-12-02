package main

import "sort"

type Names []string

func (n Names) Len() int           { return len(n) }
func (n Names) Less(i, j int) bool { return n[i] < n[j] }

func main() {
	sort.Sort(Names{"b", "a"})
}
