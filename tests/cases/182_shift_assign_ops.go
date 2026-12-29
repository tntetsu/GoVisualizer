package main

import "fmt"

func main() {
	var m uint32 = 0xff
	i := 3
	m &^= 1 << i
	fmt.Println(m)
	m |= 1 << i
	fmt.Println(m)
	m ^= 1 << i
	m &= 1 << (i + 1)
	fmt.Println(m)
	var u uint8 = 1
	u += 1 << i
	fmt.Println(u)
	var x int64 = 5
	x = x | 1<<i
	fmt.Println(x)
	var y uint64 = 1 << i
	fmt.Println(y)
	z := m & (1 << i)
	fmt.Printf("%T %v\n", z, z)
	if m&(1<<i) != 0 {
		fmt.Println("set")
	}
	var b byte
	b = 1 << i
	fmt.Println(b)
	fmt.Println(uint16(1)<<i, uint16(1<<i))
}
