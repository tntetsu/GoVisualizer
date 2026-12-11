// main の中の、エスケープしないスライスの append は、本物（Go 1.25 以降）と同じくスタックの入れ物（32 バイト）を使う（ADR-011・台帳 XR-044）
package main

import (
	"fmt"
	"slices"
	"sort"
	"strings"
)

type S24 struct{ a, b, c int }
type S40 struct{ a, b, c, d, e int }

var keep []int

func main() {
	var a []int8
	for i := range 40 {
		a = append(a, int8(i))
		if i == 0 || i == 31 || i == 32 {
			fmt.Println("int8", len(a), cap(a))
		}
	}
	var b []int32
	b = append(b, 1)
	fmt.Println("int32", len(b), cap(b))
	var c []string
	c = append(c, "a")
	fmt.Println("string", len(c), cap(c))
	c = append(c, "b", "c")
	fmt.Println("string3", len(c), cap(c))
	var d []S24
	d = append(d, S24{})
	d = append(d, S24{})
	fmt.Println("S24", len(d), cap(d))
	var e []S40
	e = append(e, S40{})
	fmt.Println("S40", len(e), cap(e))
	var g []int
	for i := range 9 {
		g = append(g, i)
		fmt.Println("grow", len(g), cap(g))
	}
	var h []int
	h = append(h, 1, 2, 3, 4, 5)
	fmt.Println("multi5", len(h), cap(h))
	var k []int
	k = append(k, 1, 2, 3)
	k = append(k, 4, 5)
	fmt.Println("multi3+2", len(k), cap(k))
	l := []int{}
	l = append(l, 1)
	fmt.Println("emptylit", len(l), cap(l))
	m := make([]int, 0)
	m = append(m, 1)
	fmt.Println("make0", len(m), cap(m))
	n := make([]int, 0, 1)
	n = append(n, 1, 2)
	fmt.Println("make01", len(n), cap(n))
	o := []int{1, 2}
	o = append(o, 3)
	fmt.Println("lit2", len(o), cap(o))
	var p []int
	p = append(p, []int{1, 2}...)
	fmt.Println("spread", len(p), cap(p))
	var q []byte
	q = append(q, "hello"...)
	fmt.Println("bytes-str", len(q), cap(q))
	for x := range 3 {
		var r []int
		r = append(r, x)
		fmt.Println("loopdecl", len(r), cap(r))
	}
	var t []int
	for x := range 3 {
		t = nil
		t = append(t, x)
		fmt.Println("reset", len(t), cap(t))
	}
	var u []int
	for x := range 3 {
		u = u[:0]
		u = append(u, x)
		fmt.Println("reslice0", len(u), cap(u))
	}
	var w []int
	if len(w) > 100 {
		w = append(w, 9)
	}
	w = append(w, 1)
	fmt.Println("second-site", len(w), cap(w))
	var x1 []int
	x1 = append(x1, 3, 1)
	slices.Sort(x1)
	fmt.Println("slices.Sort", len(x1), cap(x1))
	var x2 []int
	x2 = append(x2, 3, 1)
	sort.Ints(x2)
	fmt.Println("sort.Ints", len(x2), cap(x2))
	var x3 []string
	x3 = append(x3, "x")
	_ = strings.Join(x3, ",")
	fmt.Println("strings.Join", len(x3), cap(x3))
	var x4 []int
	x4 = append(x4, 1)
	fmt.Println("elem", x4[0])
	x4[0] = 5
	for i, v := range x4 {
		fmt.Println("range", i, v)
	}
	y := make([]int, 1)
	copy(y, x4)
	fmt.Println("copy", len(x4), cap(x4), y)
	var z []int
	z = append(z, 1)
	z = z[1:]
	z = append(z, 2)
	fmt.Println("self-reslice", len(z), cap(z))
	var esc []int
	esc = append(esc, 1)
	fmt.Println("escape", esc, len(esc), cap(esc))
	var gk []int
	gk = append(gk, 1)
	keep = gk
	fmt.Println("global", len(gk), cap(gk))
	var gr []int
	gr = append(gr, 1)
	done := make(chan bool)
	go func() { _ = len(gr); done <- true }()
	<-done
	fmt.Println("goroutine", len(gr), cap(gr))
	var arr [2][]int
	arr[0] = append(arr[0], 1)
	fmt.Println("array-elem", len(arr[0]), cap(arr[0]))
	mp := map[string][]int{}
	mp["a"] = append(mp["a"], 1)
	fmt.Println("map-value", len(mp["a"]), cap(mp["a"]))
}
