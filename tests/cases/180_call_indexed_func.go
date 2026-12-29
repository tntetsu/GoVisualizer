package main

import "fmt"

func double(x int) int { return x * 2 }
func inc(x int) int    { return x + 1 }

type T struct{ fs []func(int) int }

func main() {
	s := []func(int) int{double, inc}
	i := 1
	fmt.Println(s[i](5))
	for i := range s {
		s[i](2)
	}
	for j := range s {
		fmt.Println(s[j](2))
	}
	m := map[string]func(int) int{"d": double}
	k := "d"
	fmt.Println(m[k](4))
	t := T{s}
	fmt.Println(t.fs[i](7))
	g := [][]func(int) int{s}
	fmt.Println(g[0][i](1))
	n := 0
	s[n](3)
}
