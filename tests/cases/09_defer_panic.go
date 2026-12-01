package main

import (
	"errors"
	"fmt"
)

func f() (n int) {
	defer func() { n *= 2 }()
	n = 3
	return n + 1
}

func g() {
	defer fmt.Println("g deferred")
	defer func() {
		r := recover()
		fmt.Println("recovered:", r)
	}()
	var s []int
	_ = s[3]
}

func h() (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("caught: %v", r)
		}
	}()
	panic("boom")
}

func main() {
	fmt.Println(f())
	g()
	fmt.Println(h())
	e := errors.New("x")
	fmt.Println(e == e, e.Error(), errors.New("x") == e)
	for i := 0; i < 2; i++ {
		defer fmt.Println("main", i)
	}
}
