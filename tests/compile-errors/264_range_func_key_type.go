package main

import "fmt"

func Pairs(yield func(string, int) bool) {}

func main() {
	for k, v := range Pairs {
		var s int = k
		fmt.Println(s, v)
	}
}
