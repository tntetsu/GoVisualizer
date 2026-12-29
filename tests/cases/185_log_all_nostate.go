package main

import (
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
)

type T struct{ n int }

func (t T) String() string { return fmt.Sprintf("T<%d>", t.n) }

func report(w *strings.Builder, n int) {
	fmt.Fprintf(w, "n=%d;", n)
}

func main() {
	log.SetFlags(0)
	log.Println("start", 1, true)
	log.Print("a", "b", 1, 2, "c")
	log.Print("with newline\n")
	log.Print()
	log.Printf("n=%d %s %v", 3, "x", T{4})
	log.Println()
	fmt.Println(log.Flags(), log.Prefix() == "")
	log.SetPrefix("[app] ")
	log.Println(errors.New("bad"), T{1})
	fmt.Println(log.Prefix(), log.Flags(), log.LstdFlags, log.Ldate, log.Ltime, log.Lmicroseconds, log.Llongfile, log.Lshortfile, log.LUTC, log.Lmsgprefix)
	log.SetFlags(log.Lmsgprefix)
	log.Println("msgprefix")
	log.SetFlags(log.Lshortfile)
	log.Println("where")
	log.Printf("multi\nline")
	log.SetFlags(log.Lshortfile | log.Lmsgprefix)
	log.Print("both")
	log.SetFlags(0)
	log.SetPrefix("")
	fmt.Fprintln(os.Stderr, "warn:", 1, "x")
	fmt.Fprint(os.Stderr, "p", 1, 2, "\n")
	n, err := fmt.Fprintf(os.Stderr, "%[2]d-%[1]d\n", 1, 2)
	fmt.Fprintln(os.Stdout, "out", n, err)
	fmt.Fprintf(os.Stdout, "%05.1f|%[1]v\n", 2.5)
	os.Stdout.WriteString("ws\n")
	os.Stderr.Write([]byte("wb\n"))
	l := log.New(os.Stdout, "sub: ", log.Lmsgprefix)
	l.Print("to stdout")
	l.Printf("%d+%d", 1, 2)
	l.Println("ln", 3)
	l.SetPrefix("q ")
	l.SetFlags(0)
	l.Println(l.Prefix(), l.Flags())
	var sb strings.Builder
	l2 := log.New(&sb, "B:", 0)
	l2.Println("one")
	l2.Print("two")
	report(&sb, 5)
	fmt.Fprint(&sb, "x", 1, "\n")
	fmt.Fprintln(&sb, "end")
	fmt.Printf("%q %d\n", sb.String(), sb.Len())
	log.SetOutput(os.Stdout)
	log.Println("std to stdout")
	log.SetOutput(os.Stderr)
	d := log.Default()
	d.SetPrefix("D ")
	log.Println("via default")
	d.Println("direct")
	l.SetOutput(os.Stderr)
	l.Println("moved")
	var w = log.Writer()
	fmt.Fprintln(w, "writer")
	fmt.Fprintln(l.Writer(), "lw")
	println("builtin", 1)
	print("p\n")
}
