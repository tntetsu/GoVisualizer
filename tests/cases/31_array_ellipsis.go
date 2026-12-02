package main

import "fmt"

func main() {
	a := [...]int{1, 2, 3}
	fmt.Println(a, len(a))
	b := [...]string{2: "c", 0: "a"}
	fmt.Println(len(b), b)
	fmt.Printf("%T %T\n", a, b)
	var p = &[...]float64{1.5, 2.5}
	fmt.Println(p[1], len(p))
	c := [...][2]int{{1, 2}, {3, 4}}
	fmt.Println(c, len(c))
	for i, v := range [...]int{10, 20} {
		fmt.Println(i, v)
	}
	d := a
	d[0] = 100
	fmt.Println(a, d, a == [3]int{1, 2, 3})
}
