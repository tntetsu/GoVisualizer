package main

import "fmt"

func main() {
	var x any
	switch x.(type) {
	case int:
		fmt.Println("a")
		fallthrough
	case string:
		fmt.Println("b")
	}
}
