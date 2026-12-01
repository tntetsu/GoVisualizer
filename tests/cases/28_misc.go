package main

import (
	"fmt"
	"math"
)

// Shape は面積を持つ図形
type Shape interface {
	Area() float64
}

type Named interface {
	Name() string
}

type Sq struct{ S float64 }

func (s Sq) Area() float64 { return s.S * s.S }

func (s Sq) Name() string { return "sq" }

type Pt struct{ X, Y int }

// MyInt は int の別名
type MyInt = int

// Name は文字列の型
type Name string

var counter = 10

var names []string

func origin() Pt {
	return Pt{4, 5}
}

func bump() {
	counter++
	names = append(names, "n")
}

/* 複数の行の
   コメント */
func sign(n int) string {
	switch {
	case n < 0:
		return "-"
	case n > 0:
		return "+"
	default:
		return "0"
	}
}

func main() {
	a, b := 1, 1
	p, q := &a, &a
	r := &b
	fmt.Println(p == q, p == r, p != nil) // ポインタの比較
	seen := map[*int]string{p: "a", r: "b"}
	fmt.Println(len(seen), seen[q])
	x, y := 3.5, 2.0
	fmt.Println(min(x, y), max(a, 5, b), min(math.NaN(), 1))
	var s Shape = Sq{2}
	if n, ok := s.(Named); ok {
		fmt.Println(n.Name(), s.Area())
	}
	_, isPt := s.(interface{ Missing() })
	fmt.Println(isPt, sign(-3), sign(0), sign(9))
	var anon struct{ X, Y int }
	anon = struct{ X, Y int }{1, 2}
	pt := Pt(anon)
	fmt.Println(pt, '\U0001F600', "\U0001F600", "\a\b\f\v\\" == "\a\b\f\v\\")
	pp := &pt
	pp2 := &pt
	fmt.Println(pp == pp2, &pt.X == &pp.X)
	var z = 7
	var mi MyInt = z
	bump()
	bump()
	nm := Name("bob")
	fmt.Println(mi, counter, names, origin().Y, any(s) == s, string(nm)+"!", Name("x") == "x")
	big := make([]int64, 0)
	for i := 0; i < 1200; i++ {
		big = append(big, int64(i))
	}
	fmt.Println(len(big), cap(big), big[:1])
}
