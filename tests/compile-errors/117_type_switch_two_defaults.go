package main

import "fmt"

func main() {
	var x any = 1
	switch x.(type) {
	default:
		fmt.Println("a")
	case int:
		fmt.Println("int")
	default:
		fmt.Println("b")
	}
}
