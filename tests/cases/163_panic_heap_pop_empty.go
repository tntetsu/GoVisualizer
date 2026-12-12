// container/heap（ADR-013）：空のヒープの heap.Pop は、本物と同じく利用者の Swap の中で添字の範囲の外の panic（先に Swap(0, -1) を呼ぶ）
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
	h := &IntHeap{}
	heap.Push(h, 3)
	fmt.Println(heap.Pop(h))
	fmt.Println(heap.Pop(h))
}
