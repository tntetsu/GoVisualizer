// math/rand（ADR-014）：種を決めた rand.New(rand.NewSource(…)) は、本物と同じ列（さいころの度数・Perm・Shuffle・Float64・取り出し方の全部）
package main

import (
	"fmt"
	"math/rand"
)

func main() {
	r := rand.New(rand.NewSource(2026))
	fmt.Println(r.Intn(6)+1, r.Intn(6)+1, r.Intn(6)+1)
	fmt.Println(r.Perm(5))

	// さいころを 600 回振った度数
	counts := make([]int, 6)
	for i := 0; i < 600; i++ {
		counts[r.Intn(6)]++
	}
	fmt.Println(counts)

	// トランプのシャッフル
	cards := []string{"A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"}
	r.Shuffle(len(cards), func(i, j int) {
		cards[i], cards[j] = cards[j], cards[i]
	})
	fmt.Println(cards)

	// モンテカルロ法で円周率
	in := 0
	for i := 0; i < 2000; i++ {
		x, y := r.Float64(), r.Float64()
		if x*x+y*y < 1 {
			in++
		}
	}
	fmt.Println(4 * float64(in) / 2000)

	// 取り出し方のいろいろ
	s := rand.New(rand.NewSource(-7))
	fmt.Println(s.Int63(), s.Uint32(), s.Uint64(), s.Int31(), s.Int())
	fmt.Println(s.Int63n(1000000007), s.Int31n(97), s.Intn(1<<40), s.Int63n(1<<20), s.Int31n(64))
	fmt.Println(s.Float32(), s.Perm(0), s.Perm(1))

	// Seed で最初からやり直す。0 の種は本物と同じく決まった種に置き換わる
	s.Seed(2026)
	fmt.Println(s.Intn(6)+1, s.Intn(6)+1, s.Intn(6)+1)
	z := rand.New(rand.NewSource(0))
	fmt.Println(z.Intn(100), z.Intn(100))

	// Source を直接使う
	src := rand.NewSource(42)
	fmt.Println(src.Int63())
	src.Seed(42)
	fmt.Println(src.Int63())
}
