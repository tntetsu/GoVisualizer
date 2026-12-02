package main

import (
	"fmt"
	str "strings"
)

func main() {
	n := 1 + "a" + len(str.ToLower("B"))
	fmt.Println(n)
}
