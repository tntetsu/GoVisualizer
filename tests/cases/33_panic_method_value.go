package main

import "fmt"

type Shape interface {
	Area() int
}

type Sq struct {
	w int
}

func (s Sq) Area() int {
	return s.w * s.w
}

func main() {
	var s Shape = Sq{3}
	f := s.Area
	fmt.Println(f())
	s = nil
	g := s.Area
	fmt.Println(g())
}
