// container/heap（ADR-013）：ダイクストラ法。構造体のポインタのヒープで、index を Swap で更新し、heap.Fix で優先度を下げる
package main

import (
	"container/heap"
	"fmt"
)

type Item struct {
	node  int
	dist  int
	index int
}

type PQ []*Item

func (pq PQ) Len() int           { return len(pq) }
func (pq PQ) Less(i, j int) bool { return pq[i].dist < pq[j].dist }
func (pq PQ) Swap(i, j int) {
	pq[i], pq[j] = pq[j], pq[i]
	pq[i].index = i
	pq[j].index = j
}
func (pq *PQ) Push(x any) {
	it := x.(*Item)
	it.index = len(*pq)
	*pq = append(*pq, it)
}
func (pq *PQ) Pop() any {
	old := *pq
	n := len(old)
	it := old[n-1]
	old[n-1] = nil
	it.index = -1
	*pq = old[:n-1]
	return it
}

type Edge struct{ to, w int }

func main() {
	g := [][]Edge{
		{{1, 4}, {2, 1}},
		{{3, 1}},
		{{1, 2}, {3, 5}},
		{},
	}
	const inf = 1 << 30
	items := make([]*Item, len(g))
	pq := PQ{}
	for i := range g {
		d := inf
		if i == 0 {
			d = 0
		}
		items[i] = &Item{node: i, dist: d}
		heap.Push(&pq, items[i])
	}
	done := make([]bool, len(g))
	for pq.Len() > 0 {
		u := heap.Pop(&pq).(*Item)
		done[u.node] = true
		fmt.Println("確定", u.node, u.dist)
		for _, e := range g[u.node] {
			v := items[e.to]
			if !done[v.node] && u.dist+e.w < v.dist {
				v.dist = u.dist + e.w
				heap.Fix(&pq, v.index)
			}
		}
	}
}
