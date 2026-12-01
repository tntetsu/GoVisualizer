package main

import "fmt"

func main() {
	var n int
	fmt.Scan(&n)
	total := 0
	for i := 0; i < n; i++ {
		var x int
		fmt.Scan(&x)
		total += x
	}
	var name string
	fmt.Scan(&name)
	fmt.Println(name, total)
}
