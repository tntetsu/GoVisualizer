package main

import "fmt"

func main() {
	var i error
	_ = i.(fmt.Stringer)
}
