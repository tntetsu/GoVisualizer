package main

type Shape interface{ Area() int }

type Sq struct{}

func (q Sq) Area() float64 { return 0 }

func main() {
	var s Shape
	switch s.(type) {
	case Sq:
	}
}
