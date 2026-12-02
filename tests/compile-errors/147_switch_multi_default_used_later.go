package main

import (
	"fmt"
	"strings"
)

func main() {
	x := 1
	y := 2
	switch x {
	default:
		fmt.Println("a")
	case 1:
		fmt.Println(strings.ToUpper("b"), y)
	default:
	}
}
