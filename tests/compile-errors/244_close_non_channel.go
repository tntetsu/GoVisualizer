package main

import "fmt"

func main() {
	x := 3
	close(x)
	fmt.Println(x)
}
