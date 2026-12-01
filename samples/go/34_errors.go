package main

import (
	"errors"
	"fmt"
	"strconv"
)

func divide(a, b int) (int, error) {
	if b == 0 {
		return 0, errors.New("division by zero")
	}
	return a / b, nil
}

func main() {
	q, err := divide(7, 2)
	fmt.Println(q, err)
	q, err = divide(1, 0)
	if err != nil {
		fmt.Println("error:", err)
	}
	n, err := strconv.Atoi("12a")
	fmt.Println(n, err)
}
