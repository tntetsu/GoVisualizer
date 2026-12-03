// ジェネリクス（型パラメータ）：1 つの関数・型を、いろいろな型で使います。
// コールスタックでは、呼び出しの名前に型引数が付きます（Max[int]・Max[string]）。

package main

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
)

// Max は、大小を比べられる型（cmp.Ordered）なら何でも受け取ります
func Max[T cmp.Ordered](a, b T) T {
	if a > b {
		return a
	}
	return b
}

// Map は、スライスの要素を 1 つずつ f で変えた新しいスライスを返します
func Map[T, U any](xs []T, f func(T) U) []U {
	out := make([]U, 0, len(xs))
	for _, x := range xs {
		out = append(out, f(x))
	}
	return out
}

// Stack は、型 T の値を積む総称型です
type Stack[T any] struct {
	items []T
}

func (s *Stack[T]) Push(v T) {
	s.items = append(s.items, v)
}

func (s *Stack[T]) Pop() (T, bool) {
	var zero T
	if len(s.items) == 0 {
		return zero, false
	}
	v := s.items[len(s.items)-1]
	s.items = s.items[:len(s.items)-1]
	return v, true
}

func main() {
	fmt.Println(Max(3, 7))            // T は int（推論）
	fmt.Println(Max("go", "c"))       // T は string
	fmt.Println(Max[float64](2, 1.5)) // 型引数を書く

	words := []string{"pear", "fig", "apple"}
	lens := Map(words, func(w string) int { return len(w) })
	fmt.Println(lens)
	fmt.Println(Map(words, strings.ToUpper))

	var st Stack[int]
	for i := 1; i <= 3; i++ {
		st.Push(i * 10)
	}
	fmt.Printf("%T %v\n", st, st.items)
	for {
		v, ok := st.Pop()
		if !ok {
			break
		}
		fmt.Println("pop", v)
	}

	slices.Sort(words)
	fmt.Println(words, slices.Contains(words, "fig"), slices.Index(words, "pear"))
	fmt.Println(slices.Max(lens), slices.Min(lens))
}
