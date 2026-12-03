package main

import "fmt"

func main() {
	var s chan<- int = make(chan int)
	for v := range s {
		fmt.Println(v)
	}
}
