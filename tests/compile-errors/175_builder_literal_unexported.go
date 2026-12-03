package main

import (
	"fmt"
	"strings"
)

func main() {
	b := &strings.Builder{buf: []byte("a")}
	fmt.Println(b.String())
}
