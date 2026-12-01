package main

import (
	"fmt"
	"math"
)

func main() {
	fmt.Println(0.1+0.2, 1.0/3.0, 2.0/3.0, 100.0, 1e6, 123456.0, 1234567.0)
	fmt.Println(math.Sqrt(2), math.Pi, math.Floor(-2.5), math.Round(-2.5), math.Round(2.5))
	var f float32 = 0.1
	fmt.Println(f, f*3, float64(f))
	fmt.Printf("%.2f %.0f %.0f %.3e %g %8.3f|%-8.2f|\n", 2.675, 0.5, 1.5, 12345.6789, 0.000012345, math.Pi, 1.5)
	fmt.Printf("%v %v %v\n", math.Inf(1), math.Inf(-1), math.NaN())
	x := 10.0
	x /= 4
	fmt.Println(x, int(x), int(-x))
	fmt.Println(math.MaxInt64, float64(math.MaxInt64))
	fmt.Println(3.0, 3.5e10, 1e21, 1e-7, 5e-324)
}
