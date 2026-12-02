package main

import "fmt"

type Counter struct{ n int }

func (c *Counter) Inc() { c.n++ }

func (c Counter) Get() int { return c.n }

// 関数の最初の文で、受け取った関数の値を呼ぶ
func run(f func()) {
	f()
	f()
}

func runN(f func(), times int) {
	for i := 0; i < times; i++ {
		f()
	}
}

func apply(f func(int) int, x int) int {
	y := f(x)
	return y + 1
}

func twice(f func(int) int, x int) int {
	a := f(x)
	b := f(a)
	return b
}

func get(g func() int) int {
	v := g()
	return v
}

func maybe(f func()) bool {
	if f == nil {
		return false
	}
	f()
	return true
}

func double(n int) int {
	return n * 2
}

func compose(f, g func(int) int) func(int) int {
	h := func(n int) int {
		return g(f(n))
	}
	return h
}

func main() {
	c := Counter{}
	run(c.Inc)
	run(func() {
		c.n += 10
	})
	k := 0
	runN(func() {
		k++
	}, 3)
	fmt.Println(c.n, k)

	r := apply(double, 3)
	sq := func(n int) int {
		m := n * n
		return m
	}
	s := twice(sq, 2)
	fmt.Println(r, s)

	x := get(c.Get)
	ok1 := maybe(nil)
	ok2 := maybe(c.Inc)
	fmt.Println(x, ok1, ok2, c.n)

	h := compose(double, sq)
	t := h(3)
	u := apply(h, 1)
	fmt.Println(t, u)
}
