// iter.Pull：for range で回す代わりに、next() で値を 1 つずつ取り出せます。
// next() を呼ぶと、イテレーターが次の yield まで進んで止まり、その値が返ります。
// コールスタックでは、イテレーターのフレームが next() を呼んだ側の上につながって見えます。
// 取り出すのをやめたら stop() を呼びます（defer stop() にしておくと忘れません）。

package main

import (
	"fmt"
	"iter"
	"slices"
)

// Count は、start から 1 ずつ増える数を、止められるまで渡し続けます
func Count(start int) iter.Seq[int] {
	return func(yield func(int) bool) {
		defer fmt.Println("Count: 後始末")
		for n := start; ; n++ {
			if !yield(n) {
				return
			}
		}
	}
}

// Merge は、2 つの並んだ列を、小さい方から交互に取り出して 1 つにします
func Merge(a, b iter.Seq[int]) []int {
	nextA, stopA := iter.Pull(a)
	defer stopA()
	nextB, stopB := iter.Pull(b)
	defer stopB()

	result := []int{}
	x, okA := nextA()
	y, okB := nextB()
	for okA || okB {
		if okA && (!okB || x <= y) {
			result = append(result, x)
			x, okA = nextA()
		} else {
			result = append(result, y)
			y, okB = nextB()
		}
	}
	return result
}

func main() {
	// 2 つの列を合わせる
	odds := slices.Values([]int{1, 3, 5, 9})
	evens := slices.Values([]int{2, 4, 6})
	fmt.Println("合わせた列:", Merge(odds, evens))

	// 終わらない列から 3 つだけ取り出して、途中でやめる
	next, stop := iter.Pull(Count(10))
	for i := 0; i < 3; i++ {
		v, ok := next()
		fmt.Println("next:", v, ok)
	}
	stop() // ここで Count の後始末が動く
	v, ok := next()
	fmt.Println("stop の後:", v, ok)
}
