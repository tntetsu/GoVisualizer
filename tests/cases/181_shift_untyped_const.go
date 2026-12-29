package main

import "fmt"

type Flags uint8

type S struct {
	mask uint16
	n    int
}

func take(u uint32) uint32     { return u }
func ret(i int) uint64         { return 1 << i }
func ret2(i int) (int8, error) { return 1 << i, nil }
func anyv(v any) string        { return fmt.Sprintf("%T %v", v, v) }
func vari(xs ...uint8) int     { return len(xs) + int(xs[0]) }
func Max[T int | uint8](a, b T) T {
	if a > b {
		return a
	}
	return b
}

func main() {
	i := 3
	var j uint = 2
	a := 1 << i
	var b = 1 << i
	var c int8 = 1 << i
	d := 1<<i | 1<<j
	e := ^(1 << i)
	f := -(1 << i)
	g := (1 << i) + 1
	h := 1<<i + 1<<j + 4
	fmt.Printf("%T %v %T %v %T %v %T %v %T %v %T %v %T %v %T %v\n", a, a, b, b, c, c, d, d, e, e, f, f, g, g, h, h)
	var m uint32 = 0xffff
	m &= ^(1 << i)
	m = m &^ (1<<i | 1<<j)
	m = 1<<i | m
	m += 1<<i - 1
	fmt.Println(m, take(1<<i), ret(i), anyv(1<<i), vari(1<<i, 2))
	x, _ := ret2(i)
	var fl Flags = 1 << j
	fl |= 1 << (j + 1)
	var s S
	s.mask = 1 << i
	s.n = 1 << i
	fmt.Println(S{mask: 1 << i, n: 1 << j})
	s.mask |= 1 << 4
	arr := []uint8{1 << i, 2}
	mp := map[uint16]int64{1 << i: 1 << j}
	fmt.Println(x, fl, s, arr, mp)
	xs := make([]int, 1<<j)
	xs[1<<(j-1)] = 5
	fmt.Println(xs, xs[1<<j-1], xs[:1<<(j-1)], len(make([]int, 0, 1<<i)))
	if m&(1<<i) == 0 && 1<<i > 4 && 1<<i == 8 {
		fmt.Println("ok")
	}
	switch 1 << i {
	case 8:
		fmt.Println("eight")
	}
	var u8 uint8 = 200
	switch u8 {
	case 1 << i:
		fmt.Println("no")
	default:
		fmt.Println("default")
	}
	for k := 0; k < 1<<j; k++ {
		fmt.Print(k, " ")
	}
	fmt.Println()
	for range 1 << j {
		fmt.Print("*")
	}
	fmt.Println()
	fmt.Println(1<<i, uint16(1<<i), int64(1)<<i, 1<<i>>1, 1<<(1<<j), 'a'<<j, min(1<<i, 5), max(u8, 1<<i))
	fmt.Println(Max(1<<i, 5), Max(u8, 1<<j), 1<<i*2, 3*(1<<i), (1<<i)%5, 1<<uint8(i))
	ch := make(chan uint8, 1)
	ch <- 1 << i
	fmt.Println(<-ch)
	var p *uint16 = new(uint16)
	*p = 1 << i
	*p <<= 1
	*p |= 1 << j
	fmt.Println(*p)
	var u64 uint64 = 1<<63 | 1<<i
	var big uint64 = 1 << (i + 60)
	fmt.Println(u64, big, uint8(1)<<(i+5), u8<<1, 1<<i<<j)
	var q float64 = float64(int(1) << i)
	const k = 1 << 3
	var z uint8 = k << 1
	fn := func() uint16 { return 1<<i | 1 }
	fmt.Println(q, z, fn(), append([]uint32{}, 1<<i, 1<<j))
	var w int = 1.0 << 3
	fmt.Println(w, u8>>(1<<1), 1<<i != 1<<j, []int{1 << i, 1 << j})
}
