package main

type Counter struct {
	n int
}

func (c Counter) Get() int {
	return c.n
}

func (c *Counter) Inc() {
	c.n++
}

func main() {
	f := Counter.Get
	f(&Counter{})
}
