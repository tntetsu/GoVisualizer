package main

import "fmt"

func main() {
	var f float64
	var b bool
	var s string
	var n int
	c, err := fmt.Scan(&f, &b, &s)
	fmt.Println(f, b, s, c, err)
	c, err = fmt.Scan(&n)
	fmt.Println(n, c, err)
	c, err = fmt.Scan(&n)
	fmt.Println(n, c, err)
}
