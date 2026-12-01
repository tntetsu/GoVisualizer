package main

import "fmt"

func main() {
	x := 2.5
	for i := range x {
		fmt.Println(i)
	}
}
