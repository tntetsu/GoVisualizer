package main

import (
	"cmp"
	"fmt"
)

type P struct{ A int }

func main() {
	fmt.Println(cmp.Compare(1, "a"))
}
