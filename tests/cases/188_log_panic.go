package main

import (
	"fmt"
	"log"
)

func try() {
	defer func() {
		r := recover()
		fmt.Printf("%T %q\n", r, r)
	}()
	log.Panicf("p %d", 1)
}

func try2() {
	defer func() {
		r := recover()
		fmt.Printf("%T %q\n", r, r)
	}()
	log.Panicln("ln", 2)
}

func main() {
	log.SetFlags(0)
	log.SetPrefix("! ")
	try()
	try2()
	defer fmt.Println("deferred runs")
	log.Panic("boom", 1, 2)
}
