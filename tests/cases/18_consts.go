package main

import "fmt"

type Weekday int

const (
	Sunday Weekday = iota
	Monday
	Tuesday
)

const (
	_  = iota
	KB = 1 << (10 * iota)
	MB
	GB
)

func (d Weekday) String() string {
	return [...]string{"Sun", "Mon", "Tue"}[d]
}

func main() {
	fmt.Println(Sunday, Tuesday, Monday+1)
	fmt.Println(KB, MB, GB)
	const pi = 3.14159
	var r float64 = 2
	fmt.Println(pi*r*r, int(r*pi))
	const big = 1e300 * 1e300 / 1e300
	fmt.Println(big)
	fmt.Printf("%d %v %T\n", Monday, Monday, Monday)
	x := 'a' + 1
	fmt.Println(x, string(rune(x)))
	var y byte = 'A' + 2
	fmt.Println(y, string(y))
	fmt.Println(len("日本"), min(3, 1, 2), max(2.5, 1))
}
