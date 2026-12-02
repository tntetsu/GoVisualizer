package main

import "fmt"

func main() {
	var x any
	switch x.(type) {
	case int, string:
		fmt.Println("a")
	case int:
		fmt.Println("b")
	}
}
