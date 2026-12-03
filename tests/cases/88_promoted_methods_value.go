package main

import "fmt"

type Inner struct{ N int }

func (i Inner) String() string { return fmt.Sprintf("Inner(%d)", i.N) }

type Outer struct {
	Inner
	Label string
}

type HasS struct {
	fmt.Stringer
}

func main() {
	var p *Outer
	fmt.Println(p)
	fmt.Println(HasS{Inner{3}}.String())
	var s fmt.Stringer = HasS{Inner{4}}
	g := s.String
	fmt.Println(g())
	h := HasS{Inner{5}}.String
	fmt.Println(h())
}
