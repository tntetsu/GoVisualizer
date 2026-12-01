package main

import "fmt"

func modify(s []int) {
	s[0] = 100
}

func grow(s []int) []int {
	return append(s, 7)
}

func main() {
	a := []int{1, 2, 3}
	modify(a)
	fmt.Println(a)
	b := a[:2]
	b = grow(b)
	fmt.Println(a, b, len(b), cap(b))
	c := grow(a)
	c[0] = -1
	fmt.Println(a, c, cap(c))
	var nilS []int
	fmt.Println(nilS == nil, len(nilS), cap(nilS), nilS)
	nilS = append(nilS, 1)
	fmt.Println(nilS, cap(nilS))
	d := make([]int, 2, 5)
	e := append(d, 3)
	f := append(d, 4)
	fmt.Println(d, e, f)
	g := d[1:3:4]
	fmt.Println(g, len(g), cap(g))
	copy(d, []int{9, 8, 7})
	fmt.Println(d, e)
	h := []string{}
	for i := 0; i < 20; i++ {
		h = append(h, "x")
	}
	fmt.Println(len(h), cap(h), h[:1])
	bs := []byte{}
	bs = append(bs, 'a')
	fmt.Println(cap(bs), bs)
	type P struct{ X, Y int }
	ps := []P{}
	for i := 0; i < 6; i++ {
		ps = append(ps, P{i, i})
		fmt.Print(cap(ps), " ")
	}
	fmt.Println(ps[:1])
	big := make([]int, 0)
	caps := []int{}
	last := -1
	for i := 0; i < 2000; i++ {
		big = append(big, i)
		if cap(big) != last {
			last = cap(big)
			caps = append(caps, last)
		}
	}
	fmt.Println(caps, big[:1])
	matrix := [][]int{{1, 2}, {3, 4}}
	matrix[1] = append(matrix[1], 5)
	fmt.Println(matrix, len(matrix[1]))
	words := []string{"b", "a"}
	words = append(words, []string{"c", "d"}...)
	fmt.Println(words)
}
