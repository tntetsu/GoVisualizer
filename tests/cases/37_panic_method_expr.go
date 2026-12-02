package main

import "fmt"

type Counter struct {
	n int
}

func (c Counter) Get() int {
	return c.n
}

func main() {
	c := &Counter{n: 2}
	get := (*Counter).Get
	fmt.Println(get(c))
	c = nil
	fmt.Println(get(c))
}
