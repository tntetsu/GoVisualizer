package main

import "fmt"

type CodedError interface {
	error
	Code() int
}

type E struct{}

func (e E) Code() int { return 1 }

func main() {
	var c CodedError = E{}
	fmt.Println(c)
}
