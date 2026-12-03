package main

import "fmt"

type Number interface {
	~int | ~float64
}

type MyInt int

func Sum[T Number](xs []T) T {
	var s T
	for _, x := range xs {
		s += x
	}
	return s
}

func Double[T int | float64](a T) T {
	return a * 2
}

func Largest[T ~int | ~float64 | ~string](xs []T) T {
	m := xs[0]
	for _, x := range xs {
		if x > m {
			m = x
		}
	}
	return m
}

func Index[T comparable](xs []T, v T) int {
	for i, x := range xs {
		if x == v {
			return i
		}
	}
	return -1
}

type Shape interface {
	Area() float64
}

type Rect struct{ w, h float64 }

func (r Rect) Area() float64 { return r.w * r.h }

type Square struct{ s float64 }

func (q Square) Area() float64 { return q.s * q.s }

func Total[T Shape](xs []T) float64 {
	t := 0.0
	for _, x := range xs {
		t += x.Area()
	}
	return t
}

type Stringer interface {
	String() string
}

func (m MyInt) String() string { return fmt.Sprintf("MyInt(%d)", int(m)) }

func Join[T Stringer](xs []T) string {
	out := ""
	for i, x := range xs {
		if i > 0 {
			out += ", "
		}
		out += x.String()
	}
	return out
}

func main() {
	fmt.Println(Sum([]int{1, 2, 3}))
	fmt.Println(Sum([]float64{1.5, 2.25}))
	fmt.Println(Sum([]MyInt{4, 5}))
	fmt.Println(Double(21), Double(1.25))
	fmt.Println(Largest([]string{"go", "zig", "c"}), Largest([]MyInt{3, 9, 2}))
	fmt.Println(Index([]string{"a", "b", "c"}, "c"), Index([]int{1, 2}, 5))
	fmt.Println(Index([]Rect{{1, 2}, {3, 4}}, Rect{3, 4}))
	fmt.Println(Total([]Rect{{1, 2}, {3, 4}}), Total([]Square{{2}}))
	fmt.Println(Join([]MyInt{1, 2, 3}))
	fmt.Printf("%T %v\n", Sum([]MyInt{1}), Sum([]MyInt{1}))
}
