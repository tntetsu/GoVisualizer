package main

import "fmt"

type Box struct {
	Name string
	Ch   chan int
}

func describe(c <-chan string) int { return cap(c) }

func main() {
	var a chan int
	fmt.Println(a == nil, len(a), cap(a))
	fmt.Printf("%v %T\n", a, a)
	b := make(chan int)
	c := make(chan string, 3)
	fmt.Println(b == nil, len(b), cap(b), len(c), cap(c))
	fmt.Printf("%T %T\n", b, c)
	var s chan<- int = b
	var r <-chan string = c
	fmt.Printf("%T %T %d\n", s, r, describe(c))
	var box Box
	fmt.Println(box.Ch == nil)
	fmt.Printf("%v %+v\n", box, box)
	var cc chan chan<- int
	var cr chan (<-chan int)
	fmt.Printf("%T %T %v\n", cc, cr, cr)
	var x interface{} = b
	_, ok := x.(chan int)
	_, ok2 := x.(<-chan int)
	fmt.Println(ok, ok2)
	n := 2
	d := make(chan bool, n)
	fmt.Println(cap(d), b == b, a == nil)
	type IntCh chan int
	var ic IntCh = b
	fmt.Printf("%T %d\n", ic, cap(ic))
	arr := [2]chan int{}
	fmt.Println(arr)
	var p *chan int
	fmt.Println(p == nil)
	fmt.Printf("%#v\n", a)
}
