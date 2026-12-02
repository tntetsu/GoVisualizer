package main

import (
	"errors"
	"fmt"
)

type Stringer interface {
	String() string
}

type Shape interface {
	Area() int
	Scale(k int) Shape
}

type P struct {
	x int
}

func (p P) String() string {
	return fmt.Sprintf("P(%d)", p.x)
}

type Q struct {
	n int
}

func (q *Q) String() string {
	q.n++
	return fmt.Sprintf("Q#%d", q.n)
}

type Rect struct {
	w, h int
}

func (r Rect) Area() int {
	return r.w * r.h
}

func (r Rect) Scale(k int) Shape {
	return Rect{r.w * k, r.h * k}
}

type Named interface {
	String() string
	Name() string
}

type N struct{}

func (N) String() string { return "N" }
func (N) Name() string   { return "name" }

func main() {
	f := Stringer.String
	fmt.Println(f(P{1}))
	q := &Q{}
	fmt.Println(f(q), f(q), q.n)

	g := fmt.Stringer.String
	fmt.Println(g(P{3}))

	fmt.Println(Stringer.String(P{4}))
	var s Stringer = P{5}
	fmt.Println(Stringer.String(s))

	area := Shape.Area
	scale := Shape.Scale
	r := Rect{2, 3}
	fmt.Println(area(r), area(scale(r, 2)))
	fmt.Println(Shape.Area(Shape.Scale(r, 10)))

	e := error.Error
	fmt.Println(e(errors.New("boom")))

	nm := Named.Name
	ns := Named.String
	fmt.Println(nm(N{}), ns(N{}))

	fs := []func(Stringer) string{Stringer.String, func(s Stringer) string { return "x" + s.String() }}
	for _, h := range fs {
		fmt.Println(h(P{9}))
	}

	fmt.Printf("%T\n", f)
	fmt.Printf("%T\n", g)
	fmt.Printf("%T\n", scale)
	fmt.Printf("%T\n", e)
	fmt.Printf("%T\n", nm)
}
