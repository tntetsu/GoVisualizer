package main

import (
	"errors"
	"fmt"
)

type Named interface {
	Stringer
	Name() string
}

type Stringer interface {
	String() string
}

type CodedError interface {
	error
	Code() int
}

type Dog struct {
	name string
}

func (d Dog) String() string { return "Dog(" + d.name + ")" }
func (d Dog) Name() string   { return d.name }

type MyErr struct {
	code int
}

func (e *MyErr) Error() string { return fmt.Sprintf("my error %d", e.code) }
func (e *MyErr) Code() int     { return e.code }

func find(code int) error {
	if code == 0 {
		return nil
	}
	return &MyErr{code}
}

func describe(n Named) string {
	return n.Name() + " / " + n.String()
}

func main() {
	var n Named = Dog{"pochi"}
	fmt.Println(describe(n))
	fmt.Println(n)
	var s Stringer = n
	fmt.Println(s.String())
	fmt.Printf("%T %v\n", n, n)

	var ce CodedError = &MyErr{404}
	fmt.Println(ce.Error(), ce.Code())
	var e error = ce
	fmt.Println(e)
	err := find(500)
	if c, ok := err.(CodedError); ok {
		fmt.Println("code:", c.Code(), c)
	}
	if _, ok := errors.New("plain").(CodedError); !ok {
		fmt.Println("plain is not CodedError")
	}
	var r interface {
		fmt.Stringer
		Named
	} = Dog{"hachi"}
	fmt.Println(r.Name(), r)
	f := Named.Name
	fmt.Println(f(Dog{"taro"}))
}
