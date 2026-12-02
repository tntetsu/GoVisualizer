package main

import "fmt"

func main() {
	var x any = 2
	switch v := x.(type) {
	case int:
		fmt.Println(v + 1)
	case string:
		v = "a"
	}
	switch w := x.(type) {
	case int:
		fmt.Println("int")
		w = 3
	}
}
