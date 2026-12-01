package main

import (
	"fmt"
	"strconv"
)

type Stringer interface {
	String() string
}

type Temp float64

func (t Temp) String() string {
	return strconv.Itoa(int(t)) + "°C"
}

type Animal interface {
	Sound() string
}

type Dog struct{ Name string }
type Cat struct{ Name string }

func (d Dog) Sound() string  { return d.Name + ": woof" }
func (c *Cat) Sound() string { return c.Name + ": meow" }

type MyErr struct{ Code int }

func (e *MyErr) Error() string { return "code " + strconv.Itoa(e.Code) }

func find(n int) error {
	if n < 0 {
		return &MyErr{n}
	}
	return nil
}

func main() {
	var s Stringer = Temp(21.5)
	fmt.Println(s, Temp(3))
	animals := []Animal{Dog{"rex"}, &Cat{"tom"}}
	for _, a := range animals {
		fmt.Println(a.Sound())
	}
	var x any = 42
	if n, ok := x.(int); ok {
		fmt.Println("int", n)
	}
	_, ok := x.(string)
	fmt.Println(ok)
	fmt.Println(find(1), find(-2))
	err := find(-5)
	if e, ok := err.(*MyErr); ok {
		fmt.Println("code is", e.Code)
	}
	var items []any = []any{1, "a", 2.5, nil, true, []int{1}}
	for _, it := range items {
		fmt.Printf("%v(%T) ", it, it)
	}
	fmt.Println()
	fmt.Println(x == 42, x != "a")
}
