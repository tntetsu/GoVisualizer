package main

import "fmt"

type MyInt int

func main() {
	var m MyInt = 3
	var s string = m
	fmt.Println(s)
}
