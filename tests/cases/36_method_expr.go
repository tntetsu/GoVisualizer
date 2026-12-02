package main

import "fmt"

type Counter struct {
	n int
}

func (c Counter) Get() int {
	return c.n
}

func (c *Counter) Inc() {
	c.n++
}

func (c Counter) Add(k int) int {
	c.n += k
	return c.n
}

func (c Counter) Sum(ks ...int) int {
	s := c.n
	for _, k := range ks {
		s += k
	}
	return s
}

type Named struct {
	Counter
	name string
}

func main() {
	c := Counter{n: 1}
	get := Counter.Get
	fmt.Println(get(c))

	inc := (*Counter).Inc
	inc(&c)
	inc(&c)
	fmt.Println(c.n)

	add := Counter.Add
	fmt.Println(add(c, 10), c.n)

	pget := (*Counter).Get
	fmt.Println(pget(&c))

	fmt.Println(Counter.Get(c), Counter.Add(c, 5))
	(*Counter).Inc(&c)
	fmt.Println(c.n)

	sum := Counter.Sum
	fmt.Println(sum(c), sum(c, 1, 2, 3))
	ks := []int{10, 20}
	fmt.Println(Counter.Sum(c, ks...))

	nm := Named{Counter{7}, "x"}
	fmt.Println(Named.Get(nm))
	(*Named).Inc(&nm)
	fmt.Println(nm.n)

	fmt.Printf("%T\n", get)
	fmt.Printf("%T\n", inc)
	fmt.Printf("%T\n", pget)
	fmt.Printf("%T\n", sum)
}
