package main

import "fmt"

var ready bool

func init() {
	ready = true
}

func init() {
	var m map[string]int
	fmt.Println("ready:", ready)
	m["x"] = 1
}

func main() {
	fmt.Println("ここには来ない")
}
