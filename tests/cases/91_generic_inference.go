package main

import "fmt"

func Pick[T any](a, b T) T { return b }

func Conv[To, From int | float64](x From) To { return To(x) }

func Half[T int8](a T) T { return a / 2 }

func Pair[A, B any](a A, b B) string { return fmt.Sprintf("%T %T", a, b) }

func main() {
	x := Pick(1, 2.5)
	fmt.Printf("%T %v\n", x, x)
	r := Pick('a', 1)
	fmt.Printf("%T %v\n", r, r)
	c := Pick(1, 'b')
	fmt.Printf("%T %v\n", c, c)
	var f float32 = 1.5
	y := Pick(f, 2)
	fmt.Printf("%T %v\n", y, y)
	z := Conv[float64](3)
	fmt.Printf("%T %v\n", z, z)
	fmt.Println(Pair(1, "s"), Pair[int8](1, 2.5))
	h := Half(100)
	fmt.Printf("%T %v\n", h, h)
	v := Pick[float64](1, 2)
	fmt.Printf("%T %v\n", v, v)
}
