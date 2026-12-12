// math/rand/v2（ADR-014）：種を決めた rand.New(rand.NewPCG(…)) は、本物と同じ列（種を決めない関数・rand.N は tests/engine.test.js。題材の結果は実行ごとに同じでないといけないので）
package main

import (
	"fmt"
	"math/rand/v2"
)

func main() {
	r := rand.New(rand.NewPCG(1, 2))
	fmt.Println(r.IntN(6)+1, r.IntN(6)+1, r.IntN(6)+1)
	fmt.Println(r.Perm(5))

	counts := make([]int, 6)
	for range 600 {
		counts[r.IntN(6)]++
	}
	fmt.Println(counts)

	words := []string{"go", "rust", "java", "python", "c"}
	r.Shuffle(len(words), func(i, j int) { words[i], words[j] = words[j], words[i] })
	fmt.Println(words)

	fmt.Println(r.Int64(), r.Uint32(), r.Uint64(), r.Int32(), r.Int(), r.Uint())
	fmt.Println(r.Int64N(1000000007), r.Uint64N(1<<63+5), r.Int32N(97), r.Uint32N(64), r.UintN(10))
	fmt.Println(r.Float64(), r.Float32())

	// 棄却が起きやすい大きな n（本物と同じ所でやり直す）
	s := rand.New(rand.NewPCG(1, 2))
	for range 12 {
		fmt.Print(s.Uint64N(3<<61), " ")
	}
	fmt.Println()

	p := rand.NewPCG(3, 4)
	fmt.Println(p.Uint64())
	p.Seed(3, 4)
	fmt.Println(p.Uint64())
	q := rand.New(p)
	fmt.Println(q.IntN(1000))
	fmt.Printf("%T %T\n", p, q)
}
