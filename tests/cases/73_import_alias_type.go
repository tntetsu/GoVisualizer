package main

import (
	"errors"
	f "fmt"
	str "strings"
)

type wrap struct {
	sb str.Builder
	n  int
}

func build(parts []string) string {
	var b str.Builder
	for i, p := range parts {
		if i > 0 {
			b.WriteString(", ")
		}
		b.WriteString(p)
	}
	return b.String()
}

func main() {
	f.Println(build([]string{"a", "b", "c"}))
	var w wrap
	w.sb.WriteString("hi")
	w.n = w.sb.Len()
	f.Println(w.sb.String(), w.n)
	p := &str.Builder{}
	p.WriteByte('x')
	f.Println(p.String())
	var e error = errors.New("e")
	f.Println(e)
}
