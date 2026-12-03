package main

import "fmt"

func Conv[From, To int | float64](x From) To { return To(x) }

func main() {
	fmt.Println(Conv[int](3))
}
