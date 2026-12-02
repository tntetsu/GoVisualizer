package main

import "fmt"

func main() {
	var x interface{} = 1
	switch v := x.(type) {
	case int:
		fmt.Println("int")
	default:
		fmt.Println("other")
	}
}
