package main

import "fmt"

type Point struct {
	X, Y int
}

type Named struct {
	Point
	Name string
}

func (p Point) Dist() int {
	return p.X*p.X + p.Y*p.Y
}

func (p *Point) Move(dx, dy int) {
	p.X += dx
	p.Y += dy
}

func newPoint(x, y int) *Point {
	return &Point{x, y}
}

func main() {
	a := Point{1, 2}
	b := a
	b.X = 10
	fmt.Println(a, b, a == b)
	a.Move(1, 1)
	fmt.Println(a, a.Dist())
	p := newPoint(3, 4)
	p.Move(-3, -4)
	fmt.Println(*p, p.Dist())
	n := Named{Point{5, 6}, "n"}
	fmt.Println(n.X, n.Point.Y, n.Dist())
	n.Move(1, 1)
	fmt.Printf("%v %+v\n", n, n)
	arr := [2]Point{{1, 1}, {2, 2}}
	arr2 := arr
	arr2[0].X = 99
	fmt.Println(arr, arr2)
	ps := []*Point{{1, 1}, {2, 2}}
	for _, q := range ps {
		q.Move(10, 10)
	}
	fmt.Println(*ps[0], *ps[1])
	var zero Point
	fmt.Println(zero, zero == Point{})
	anon := struct{ A, B int }{1, 2}
	fmt.Println(anon)
}
