package main

import (
	"fmt"
	"log"
	"os"
)

func work(l *log.Logger) {
	defer fmt.Println("deferred")
	l.Fatalf("fatal %d", 7)
}

func main() {
	work(log.New(os.Stderr, "x: ", 0))
}
