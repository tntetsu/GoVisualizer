package main

import (
	"fmt"
	"log"
)

func main() {
	log.SetFlags(0)
	defer fmt.Println("no")
	log.Fatalln("ln", 1)
}
