package main

import (
	"errors"
	"fmt"
	"strconv"
)

type MyErr struct {
	Code int
}

func (e *MyErr) Error() string {
	return "my error " + strconv.Itoa(e.Code)
}

func find(code int) error {
	if code > 0 {
		return fmt.Errorf("find: %w", &MyErr{code})
	}
	return nil
}

func main() {
	_, err := strconv.Atoi("12a")
	fmt.Printf("%T\n", err)
	fmt.Println(err)
	fmt.Println(errors.Is(err, strconv.ErrSyntax))
	fmt.Println(errors.Is(err, strconv.ErrRange))
	var ne *strconv.NumError
	if errors.As(err, &ne) {
		fmt.Println(ne.Func, ne.Num, ne.Err)
		fmt.Println(ne.Err == strconv.ErrSyntax)
	}
	fmt.Println(errors.Unwrap(err) == strconv.ErrSyntax)

	_, err = strconv.ParseInt("99999999999999999999", 10, 64)
	fmt.Println(err, errors.Is(err, strconv.ErrRange))
	_, err = strconv.ParseBool("yes")
	fmt.Printf("%T %v\n", err, err)
	_, err = strconv.ParseFloat("x1", 64)
	wrapped := fmt.Errorf("read: %w", err)
	fmt.Println(wrapped)
	fmt.Println(errors.As(wrapped, &ne), ne.Func)

	var me *MyErr
	err = find(7)
	if errors.As(err, &me) {
		fmt.Println("found", me.Code, me)
	}
	fmt.Println(errors.As(find(0), &me))
	fmt.Println(errors.As(errors.New("plain"), &me))

	var target error
	fmt.Println(errors.As(err, &target), target)

	j := errors.Join(errors.New("a"), nil, err)
	fmt.Printf("%T\n", j)
	fmt.Println(j)
	fmt.Println(errors.Is(j, err), errors.As(j, &me), me.Code)
	fmt.Println(errors.Join(nil, nil) == nil)
	fmt.Println(errors.Unwrap(j) == nil)
}
