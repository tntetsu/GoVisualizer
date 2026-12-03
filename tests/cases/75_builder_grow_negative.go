package main

import (
	"fmt"
	"strings"
)

func main() {
	var b strings.Builder
	b.WriteString("ok")
	fmt.Println(b.String())
	b.Grow(-1)
}
