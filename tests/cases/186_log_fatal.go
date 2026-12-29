package main

import (
	"fmt"
	"log"
)

func main() {
	defer fmt.Println("deferred")
	log.SetFlags(0)
	fmt.Println("before")
	log.Fatal("bye ", 3)
	fmt.Println("after")
}
