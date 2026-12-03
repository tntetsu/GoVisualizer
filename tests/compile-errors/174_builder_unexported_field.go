package main

import (
	"fmt"
	str "strings"
)

func main() {
	var b str.Builder
	b.WriteString("a")
	fmt.Println(len(b.buf))
}
