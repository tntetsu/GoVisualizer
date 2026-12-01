package main

import "fmt"

func safeDivide(a, b int) (result int) {
	defer func() {
		if r := recover(); r != nil {
			fmt.Println("recovered:", r)
			result = -1
		}
	}()
	return a / b
}

func main() {
	defer fmt.Println("main: done")
	for i := 0; i < 3; i++ {
		defer fmt.Println("deferred", i)
	}
	fmt.Println(safeDivide(10, 2))
	fmt.Println(safeDivide(1, 0))
}
