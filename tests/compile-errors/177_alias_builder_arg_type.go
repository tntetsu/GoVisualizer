package main

import (
	"fmt"
	sb "strings"
)

func main() {
	var b sb.Builder
	b.WriteString(1)
	fmt.Println(b.String())
}
