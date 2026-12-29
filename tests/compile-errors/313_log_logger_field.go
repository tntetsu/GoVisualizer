package main

import "log"

func main() {
	l := log.Default()
	l.prefix = "x"
}
