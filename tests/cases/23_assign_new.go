package main

import "fmt"

type Point struct{ X, Y int }

type Box struct {
	Min, Max Point
	Tags     [2]string
}

func pair() (int, string) {
	return 7, "seven"
}

func passThrough() (int, string) {
	return pair()
}

func main() {
	a := Point{1, 2}
	b := Point{3, 4}
	p := &a
	a = b
	b.X = 100
	fmt.Println(a, b, *p)
	*p = Point{9, 9}
	fmt.Println(a)
	arr := [3]int{1, 2, 3}
	arr2 := [3]int{}
	arr2 = arr
	arr[0] = 50
	fmt.Println(arr, arr2)
	bx := Box{Point{0, 0}, Point{1, 1}, [2]string{"a", "b"}}
	other := bx
	other.Min.X = 5
	other.Tags[0] = "z"
	bx.Max = other.Min
	fmt.Println(bx, other)
	n := new(int)
	*n += 5
	q := new(Point)
	q.Y = 3
	fmt.Println(*n, *q)
	fmt.Println(min(3, 1, 2), max(1.5, 2.5), min("b", "a"), max(2, 7, 4))
	m := map[string]int{"a": 1}
	s := []int{1, 2, 3}
	clear(m)
	clear(s)
	fmt.Println(len(m), s)
	var i, v int
	for i, v = range []int{10, 20} {
	}
	fmt.Println(i, v)
	x, y := passThrough()
	var k, w = pair()
	fmt.Println(x, y, k, w)
	parr := &arr
	fmt.Println(len(parr), parr[1:], cap(arr))
	for idx := range parr {
		parr[idx]++
	}
	fmt.Println(arr)
	h := 0x1p-2
	o := 0o17 + 017 + 0b101
	fmt.Println(h, o, "\101\x41é", 'é', 1_000)
	/* 複数の行の
	   コメント */
	switch z := 3; {
	case z > 2:
		fmt.Println("big")
	}
	println("to stderr")
	print("x", 1, 2.5, true, "\n")
outer:
	for _, r := range "ab" {
		for j := 0; j < 2; j++ {
			if j == 1 {
				continue outer
			}
			fmt.Println(string(r), j)
		}
	}
}
