package main

import "fmt"

type T struct{}

func (t *T) Error() string { return "" }

func main() {
	var e error
	switch e.(type) {
	case T:
		fmt.Println(1)
	}
}
