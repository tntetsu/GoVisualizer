package main

type P struct{}

func (p P) M(a int) {}

func main() {
	var p P
	p.M()
}
