// イテレーター（range で回す関数）：for range で、関数を回せます。
// 関数は yield を呼ぶたびに、値を 1 つ渡します。for の本体は、その yield の中で動きます。
// コールスタックでは、本体は main-range1 という名前のフレームになります。
// 本体で break すると yield が false を返し、関数は後始末（defer）をしてから戻ります。

package main

import (
	"fmt"
	"iter"
	"maps"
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

// Evens は、seq の値のうち偶数だけを渡します
func Evens(seq iter.Seq[int]) iter.Seq[int] {
	return func(yield func(int) bool) {
		for v := range seq {
			if v%2 == 0 {
				if !yield(v) {
					return
				}
			}
		}
	}
}

func main() {
	// 自作のイテレーター：5 を超えたら break する
	for n := range Count(1) {
		if n > 5 {
			break
		}
		fmt.Println("n =", n)
	}

	// イテレーターをつないで、スライスに集める
	firsts := []int{}
	for v := range Evens(Count(1)) {
		firsts = append(firsts, v)
		if len(firsts) == 3 {
			break
		}
	}
	fmt.Println("偶数:", firsts)

	// 標準のイテレーター：slices.All・slices.Collect
	fruits := []string{"banana", "apple", "cherry"}
	for i, f := range slices.All(fruits) {
		fmt.Println(i, f)
	}
	copied := slices.Collect(slices.Values(fruits))
	fmt.Println("写し:", copied)

	// map のキーを並べて回す（map の順は決まっていないので、Sorted で並べる）
	stock := map[string]int{"pen": 3, "note": 5, "eraser": 1}
	for _, k := range slices.Sorted(maps.Keys(stock)) {
		fmt.Println(k, stock[k])
	}
}
