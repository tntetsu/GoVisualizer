package main

import "fmt"

type Rect struct {
	Width  float64
	Height float64
}

func (r Rect) Area() float64 {
	return r.Width * r.Height
}

func (r *Rect) Scale(k float64) {
	r.Width *= k
	r.Height *= k
}

func main() {
	r := Rect{Width: 3, Height: 4}
	fmt.Println(r.Area())
	r.Scale(2)
	fmt.Println(r, r.Area())
	p := &r
	p.Width = 1
	fmt.Printf("%+v\n", r)
}
