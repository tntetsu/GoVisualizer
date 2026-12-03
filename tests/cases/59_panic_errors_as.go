package main

import (
	"errors"
	"fmt"
	"strconv"
)

func try(target any) {
	defer func() {
		r := recover()
		fmt.Printf("%T %v\n", r, r)
	}()
	errors.As(errors.New("x"), target)
}

func main() {
	var ne *strconv.NumError
	try(nil)
	try(ne)
	var n strconv.NumError
	try(&n)
	_, err := strconv.ParseInt("7", 1, 64)
	fmt.Println(err, errors.As(err, &ne), ne.Err)
	_, err = strconv.ParseInt("7", 10, 65)
	fmt.Println(err)
	fmt.Println(errors.Is(err, strconv.ErrSyntax))
	errors.As(err, 3)
}
