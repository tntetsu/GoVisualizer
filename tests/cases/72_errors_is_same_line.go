package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type MyErr struct {
	Code int
}

func (e MyErr) Error() string {
	return fmt.Sprintf("code %d", e.Code)
}

type Multi struct {
	errs []error
}

func (m *Multi) Error() string {
	return "multi"
}

func (m *Multi) Unwrap() []error {
	return m.errs
}

func sq(x int) int {
	y := x * x
	return y
}

func main() {
	var m error = &Multi{[]error{nil, MyErr{7}, ErrNotFound}}
	fmt.Println(errors.Is(m, ErrNotFound), errors.Is(m, MyErr{7}), errors.Is(m, MyErr{8}), errors.Unwrap(m))
	if errors.Is(fmt.Errorf("deep: %w", m), MyErr{7}) {
		fmt.Println("deep ok")
	}
	a := sq(1) + sq(2) + sq(3)
	fmt.Println(a, sq(sq(2)))
}
