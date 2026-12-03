package main

import (
	"fmt"
	"strings"
)

func main() {
	var b strings.Builder
	for i := 0; i < 12; i++ {
		b.WriteString("abc")
		fmt.Print(b.Len(), "/", b.Cap(), " ")
	}
	fmt.Println()
	var g strings.Builder
	g.Grow(5)
	fmt.Println(g.Len(), g.Cap())
	g.WriteString("hello!")
	fmt.Println(g.Len(), g.Cap())
	g.Grow(100)
	fmt.Println(g.Len(), g.Cap())
	n, err := g.WriteRune('あ')
	fmt.Println(n, err, g.Len())
	g.Reset()
	fmt.Println(g.Len(), g.Cap(), g.String() == "")
	c := g
	c.WriteByte('z')
	k, _ := c.Write([]byte("yx"))
	fmt.Println(k, c.Len(), c.Cap())
	c.WriteString("")
	fmt.Println(c.String())
	d := b
	defer func() { fmt.Println(recover()) }()
	d.WriteString("x")
}
