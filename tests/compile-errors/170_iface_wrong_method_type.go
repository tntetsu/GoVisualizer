package main

import "fmt"

type Shape interface {
	Scale(f float64) float64
}

type Sq struct{ s int }

func (q Sq) Scale(f int) float64 { return float64(q.s * f) }

func main() {
	var s Shape = Sq{2}
	fmt.Println(s)
}
