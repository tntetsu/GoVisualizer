package main

import (
	"fmt"
	"sort"
)

// map を range で回し、キーを並べ替えて出す（04_maps.go から分けた）。
// 本物は回す順序が毎回違うので、変数の状態の変化は比べない（名前の _nostate）。並べ替えた出力は比べる
func main() {
	ages := map[string]int{"alice": 30, "bob": 26, "carol": 35}
	keys := []string{}
	for k := range ages {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	fmt.Println(keys)
	sum := 0
	for _, v := range ages {
		sum += v
	}
	fmt.Println(sum)
}
