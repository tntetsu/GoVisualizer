package main

import "fmt"

type S interface{ Area() float64 }

func main() {
	var s S
	switch s.(type) {
	case int:
		fmt.Println("int")
	}
}
