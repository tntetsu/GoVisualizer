// container/list（ADR-015）：両端キューとして使う。幅優先探索（後ろに入れて前から出す）と、両端からの出し入れ
package main

import (
	"container/list"
	"fmt"
)

func main() {
	graph := map[int][]int{0: {1, 2}, 1: {3}, 2: {3, 4}, 3: {5}, 4: {5}, 5: {}}
	dist := []int{0, -1, -1, -1, -1, -1}
	q := list.New()
	q.PushBack(0)
	for q.Len() > 0 {
		v := q.Remove(q.Front()).(int)
		for _, w := range graph[v] {
			if dist[w] < 0 {
				dist[w] = dist[v] + 1
				q.PushBack(w)
			}
		}
	}
	fmt.Println(dist)

	d := list.New()
	for i := 1; i <= 3; i++ {
		d.PushBack(i * 10)
		d.PushFront(-i)
	}
	fmt.Println(d.Remove(d.Back()), d.Remove(d.Front()), d.Len())
	sum := 0
	for e := d.Front(); e != nil; e = e.Next() {
		sum += e.Value.(int)
	}
	fmt.Println(sum)
}
