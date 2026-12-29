package main

import "fmt"

const signs = "-0+"

func main() {
	for d := -1; d <= 1; d++ {
		c := "-0+"[d+1]
		fmt.Printf("%c %T\n", c, c)
	}
	d := 1
	fmt.Println(string("abc"[d]), signs[d], "hello"[d:], signs[:d])
	fmt.Println(string("0123456789abcdef"[d*7]))
	fmt.Println(len("abc"[d:]))
}
