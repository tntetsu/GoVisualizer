// container/heap（ADR-013）：Init・Push・Pop・Remove・Fix と、ヒープソート。利用者の Len・Less・Swap・Push・Pop を本物と同じ順に呼ぶ
package main

import (
	"container/heap"
	"fmt"
)

type IntHeap []int

func (h IntHeap) Len() int           { return len(h) }
func (h IntHeap) Less(i, j int) bool { return h[i] < h[j] }
func (h IntHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *IntHeap) Push(x any)        { *h = append(*h, x.(int)) }
func (h *IntHeap) Pop() any {
	old := *h
	n := len(old)
	x := old[n-1]
	*h = old[:n-1]
	return x
}

func main() {
	h := &IntHeap{5, 2, 8}
	heap.Init(h)
	heap.Push(h, 1)
	fmt.Println(*h)
	for h.Len() > 0 {
		fmt.Print(heap.Pop(h), " ")
	}
	fmt.Println()

	// ヒープソート
	data := []int{9, 4, 7, 1, 8, 2, 6, 3, 5, 0}
	s := &IntHeap{}
	for _, v := range data {
		heap.Push(s, v)
	}
	fmt.Println(*s)
	sorted := []int{}
	for s.Len() > 0 {
		sorted = append(sorted, heap.Pop(s).(int))
	}
	fmt.Println(sorted)

	// Remove と Fix
	r := &IntHeap{3, 1, 4, 1, 5, 9, 2, 6}
	heap.Init(r)
	fmt.Println(*r)
	fmt.Println(heap.Remove(r, 2), *r)
	fmt.Println(heap.Remove(r, r.Len()-1), *r)
	(*r)[0] = 7
	heap.Fix(r, 0)
	fmt.Println(*r)
	(*r)[r.Len()-1] = 0
	heap.Fix(r, r.Len()-1)
	fmt.Println(*r)
}
