package main

import (
	"errors"
	"fmt"
)

type Counter struct {
	n int
}

func (c Counter) Get() int {
	return c.n
}

func (c *Counter) Inc() {
	c.n++
}

func (c Counter) Add(d int) int {
	return c.n + d
}

// 値のレシーバ：呼んだ先で変えても、覚えた値は変わらない
func (c Counter) Bump() int {
	c.n += 1000
	return c.n
}

type Namer interface {
	String() string
}

type Name string

func (n Name) String() string {
	return "名前:" + string(n)
}

func main() {
	c := Counter{n: 1}

	// 値のレシーバ：メソッドの値を作った時点で c が写される
	get := c.Get
	c.n = 10
	fmt.Println(get(), c.Get())

	// ポインタのレシーバ：&c が共有される
	inc := c.Inc
	inc()
	inc()
	fmt.Println(c.n)

	actions := []func(){c.Inc, c.Inc, c.Inc}
	for _, a := range actions {
		a()
	}
	fmt.Println(c.n)

	add := c.Add
	c.n = 100
	fmt.Println(add(5))

	bump := c.Bump
	fmt.Println(bump(), bump(), c.n)

	p := &c
	g := p.Get
	p.n = 200
	fmt.Println(g(), p.Get())

	h := p.Inc
	h()
	fmt.Println(c.n)

	fs := []func() int{c.Get, p.Get}
	c.n = 0
	for _, f := range fs {
		fmt.Println(f())
	}
	fmt.Printf("%T\n", add)

	// インターフェース：その時点の動的な型の値を覚える
	var s Namer = Name("A")
	str := s.String
	s = Name("B")
	fmt.Println(str(), s.String())

	err := errors.New("boom")
	e := err.Error
	fmt.Println(e())

	defer c.Inc()
	dec := c.Get
	defer fmt.Println(dec())
}
