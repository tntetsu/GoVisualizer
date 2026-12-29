package main

import (
	"fmt"
	"io"
	"log"
	"os"
	"strings"
)

func emit(w io.Writer, s string) (int, error) {
	return fmt.Fprintf(w, "<%s>\n", s)
}

func main() {
	var w io.Writer = os.Stdout
	emit(w, "a")
	w = os.Stderr
	emit(w, "b")
	var sb strings.Builder
	w = &sb
	n, err := emit(w, "héllo")
	fmt.Println(n, err, sb.String())
	lg := log.New(w, "", 0)
	lg.Println("z")
	fmt.Print(sb.String())
	ws := []io.Writer{os.Stdout, os.Stderr}
	for i, x := range ws {
		fmt.Fprintln(x, "w", i)
	}
	n2, err2 := os.Stdout.Write([]byte("raw\n"))
	n3, _ := os.Stdout.WriteString("str\n")
	fmt.Println(n2, err2, n3)
	fmt.Fprint(os.Stdout, "no newline")
	fmt.Fprintln(os.Stdout)
	var nilw io.Writer
	fmt.Println(nilw == nil, w != nil)
}
