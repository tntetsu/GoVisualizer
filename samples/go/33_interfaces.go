package main

import "fmt"

type Shape interface {
	Area() float64
}

type Square struct {
	Side float64
}

type Circle struct {
	Radius float64
}

func (s Square) Area() float64 {
	return s.Side * s.Side
}

func (c Circle) Area() float64 {
	return 3.14 * c.Radius * c.Radius
}

func main() {
	shapes := []Shape{Square{Side: 2}, Circle{Radius: 1}, Square{Side: 3}}
	total := 0.0
	for _, s := range shapes {
		a := s.Area()
		fmt.Printf("%T %.2f\n", s, a)
		total += a
	}
	fmt.Println("total:", total)
}
