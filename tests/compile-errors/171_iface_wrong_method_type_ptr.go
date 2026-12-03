package main

import "fmt"

type Shape interface {
	Area() int
	Name() string
}

type Sq struct{ s int }

func (q *Sq) Area() int    { return q.s }
func (q Sq) Name() int     { return 0 }

func main() {
	var s Shape
	s = &Sq{2}
	fmt.Println(s)
}
