package main

import (
	"errors"
	"fmt"
)

func main() {
	err := errors.New("something failed")
	fmt.Println("start")
	panic(err)
}
