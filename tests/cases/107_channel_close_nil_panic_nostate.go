package main

import "fmt"

func main() {
	var ch chan string
	fmt.Println("close nil")
	close(ch)
}
