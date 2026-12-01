package main

import (
	"fmt"
	"math"
)

func main() {
	var a int8 = 127
	a++
	fmt.Println(a)
	var b uint8 = 0
	b--
	fmt.Println(b)
	var c int32 = math.MaxInt32
	c += 1
	fmt.Println(c)
	var d int64 = math.MaxInt64
	d++
	fmt.Println(d)
	var e uint64 = 1 << 63
	e *= 2
	fmt.Println(e)
	x := 9007199254740993
	fmt.Println(x, x+1, x*3)
	y := -7
	fmt.Println(y/2, y%2, y>>1, uint32(y), y&^3, ^y)
	big := 1 << 62
	fmt.Println(big*4, big*2)
	var u uint = 3
	fmt.Println(u - 5)
	fmt.Println(7/2, 7.0/2, float64(7)/2)
	const huge = 1 << 100
	fmt.Println(huge >> 98)
	var m int64 = math.MinInt64
	fmt.Println(m/-1, -m)
	h := 0
	for i := 0; i < 20; i++ {
		h = h*31 + i
	}
	fmt.Println(h)
	k := 1
	for i := 0; i < 70; i++ {
		k *= 3
	}
	fmt.Println(k)
}
