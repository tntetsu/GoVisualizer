package main

import "fmt"

func main() {
	var x interface {
		fmt.Stringer
		Name() string
	} = 1
	fmt.Println(x)
}
