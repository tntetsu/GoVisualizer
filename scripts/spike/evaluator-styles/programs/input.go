package main

import "fmt"

func main() {
	total := 0
	for x := readInt(); x != 0; x = readInt() {
		total += x
	}
	fmt.Println(total)
}
